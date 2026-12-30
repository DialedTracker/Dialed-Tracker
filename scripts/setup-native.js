// Creates and configures the native iPhone / Android project from www/.
// Runs on Codemagic (no Mac needed on your side), and also works on a Mac or PC.
//   node scripts/setup-native.js ios
//   node scripts/setup-native.js android
// Safe to run more than once.
const fs = require('fs'), path = require('path'), os = require('os'), { execSync } = require('child_process');
const root = path.join(__dirname, '..');
const run = (cmd) => { console.log('> ' + cmd); execSync(cmd, { cwd: root, stdio: 'inherit' }); };
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => fs.writeFileSync(path.join(root, p), s);
const has = (p) => fs.existsSync(path.join(root, p));
const pkg = JSON.parse(read('package.json'));
const VERSION = process.env.APP_VERSION || pkg.version;
const BUILD = parseInt(process.env.BUILD_NUMBER || '1', 10);
const platform = process.argv[2];
if (!['ios', 'android'].includes(platform)) { console.error('Usage: node scripts/setup-native.js ios|android'); process.exit(1); }

// 1. native project
if (!has(platform)) run(platform === 'ios' ? 'npx cap add ios --packagemanager SPM' : 'npx cap add android');

// 2. icons and splash screen from assets/
run(`npx @capacitor/assets generate --${platform} --iconBackgroundColor "#ffffff" --iconBackgroundColorDark "#000000" --splashBackgroundColor "#050608" --splashBackgroundColorDark "#050608"`);

if (platform === 'ios') {
  // 2b. app icon follows the phone: black D on white in light mode, white D on black in dark mode (iOS 18+)
  {
    const set = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
    const cj = path.join(root, set, 'Contents.json');
    if (fs.existsSync(cj)) {
      fs.copyFileSync(path.join(root, 'native/icons/dialed-icon-1024-dark.png'), path.join(root, set, 'AppIcon-Dark-1024.png'));
      const c = JSON.parse(fs.readFileSync(cj, 'utf8'));
      c.images = (c.images || []).filter(i => !i.appearances);
      const base = c.images.find(i => i.size === '1024x1024') || {};
      c.images.push({ appearances: [{ appearance: 'luminosity', value: 'dark' }], filename: 'AppIcon-Dark-1024.png', idiom: base.idiom || 'universal', platform: 'ios', size: '1024x1024' });
      fs.writeFileSync(cj, JSON.stringify(c, null, 2) + '\n');
      console.log('App icon: light + dark versions');
    } else console.warn('WARNING: ' + set + ' not found, dark app icon skipped');
  }

  // 3. Info.plist: permission texts, background GPS, no export-compliance prompt
  const plistPath = 'ios/App/App/Info.plist';
  let plist = read(plistPath);
  const adds = read('native/ios/Info.plist-additions.xml').replace(/<!--[\s\S]*?-->/g, '');
  const entries = [...adds.matchAll(/<key>([^<]+)<\/key>\s*(<array>[\s\S]*?<\/array>|<string>[\s\S]*?<\/string>|<true\/>|<false\/>)/g)];
  entries.push([null, 'ITSAppUsesNonExemptEncryption', '<false/>']);
  for (const [, key, val] of entries) {
    if (plist.includes(`<key>${key}</key>`)) continue;
    plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `\t<key>${key}</key>\n\t${val.trim()}\n</dict>\n</plist>\n`);
  }
  // 3a. dialed:// links: tapping the Live Activity opens the active workout or run
  if (!plist.includes('<string>dialed</string>')) {
    const urlType = `<dict>\n\t\t\t<key>CFBundleURLName</key>\n\t\t\t<string>com.dialedtracker.app.live</string>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array><string>dialed</string></array>\n\t\t</dict>`;
    if (plist.includes('<key>CFBundleURLTypes</key>')) plist = plist.replace(/<key>CFBundleURLTypes<\/key>\s*<array>/, m => `${m}\n\t\t${urlType}`);
    else plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t${urlType}\n\t</array>\n</dict>\n</plist>\n`);
  }
  // 3b. Meta ads measurement: only when the Meta app ID and client token are set in Codemagic.
  //     Without them nothing Meta-related goes into the app (no SDK, no tracking prompt).
  {
    // Off switch: the keys are in Codemagic, but the pixel stays out of builds until the privacy policy and
    // App Store privacy label say DIALED uses Meta to measure ads. Set to true in the 1.4.1 release commit.
    const META_ENABLED = true;
    const id = (process.env.DIALED_META_APP_ID || '').trim(), tok = (process.env.DIALED_META_CLIENT_TOKEN || '').trim();
    if (!META_ENABLED && id) console.log('Meta ads measurement: keys found, but META_ENABLED is false in setup-native.js');
    if (META_ENABLED && id && tok && /^\d+$/.test(id)) {
      const esc = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const metaKeys = [
        ['FacebookAppID', `<string>${esc(id)}</string>`],
        ['FacebookClientToken', `<string>${esc(tok)}</string>`],
        ['FacebookDisplayName', '<string>DIALED</string>'],
        ['FacebookAutoLogAppEventsEnabled', '<true/>'],
        ['FacebookAdvertiserIDCollectionEnabled', '<true/>'],
        ['NSUserTrackingUsageDescription', '<string>DIALED uses this to see which of our ads brought you here, so we can show our ads to people who will enjoy the app. We never sell your data.</string>'],
      ];
      for (const [key, val] of metaKeys) {
        if (plist.includes(`<key>${key}</key>`)) continue;
        plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `\t<key>${key}</key>\n\t${val}\n</dict>\n</plist>\n`);
      }
      // Meta's SKAdNetwork IDs, so Apple can credit installs from Meta ads
      if (!plist.includes('<key>SKAdNetworkItems</key>')) {
        const ids = ['v9wttpbfk9.skadnetwork', 'n38lu8286q.skadnetwork'];
        const arr = ids.map(i => `\t\t<dict>\n\t\t\t<key>SKAdNetworkIdentifier</key>\n\t\t\t<string>${i}</string>\n\t\t</dict>`).join('\n');
        plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `\t<key>SKAdNetworkItems</key>\n\t<array>\n${arr}\n\t</array>\n</dict>\n</plist>\n`);
      }
      process.env.META_SDK = '1';
      console.log('Meta ads measurement: ON (app ID set)');
    } else {
      process.env.META_SDK = '0';
      console.log('Meta ads measurement: off (DIALED_META_APP_ID / DIALED_META_CLIENT_TOKEN not set)');
    }
  }
  write(plistPath, plist);

  // 4. Apple Health plugin + entitlement
  for (const f of ['DialedHealthPlugin.swift', 'DialedLivePlugin.swift', 'DialedWatchPlugin.swift', 'DialedMetaPlugin.swift', 'DialedScanPlugin.swift', 'DialedApplePlugin.swift', 'DialedActivityAttributes.swift', 'DialedActivityIntents.swift', 'MainViewController.swift', 'App.entitlements'])
    fs.copyFileSync(path.join(root, 'native/ios', f), path.join(root, 'ios/App/App', f));
  // Live Activity widget extension (target is added by ios-project.rb)
  fs.mkdirSync(path.join(root, 'ios/App/DialedLive'), { recursive: true });
  for (const f of ['DialedLiveWidget.swift', 'Info.plist'])
    fs.copyFileSync(path.join(root, 'native/ios/DialedLive', f), path.join(root, 'ios/App/DialedLive', f));
  // Apple Watch app (target is added by ios-project.rb when its signing profile is available)
  const copyDir = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const e of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, e.name), b = path.join(to, e.name); if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b); } };
  copyDir(path.join(root, 'native/ios/DialedWatch'), path.join(root, 'ios/App/DialedWatch'));
  const WATCH_ID = (process.env.BUNDLE_ID || 'com.dialedtracker.app') + '.watchkitapp';
  const watchProfile = () => {
    if (process.env.WATCH_APP === '0') return 'turned off (WATCH_APP=0)';
    const dirs = [path.join(os.homedir(), 'Library/MobileDevice/Provisioning Profiles'), path.join(os.homedir(), 'Library/Developer/Xcode/UserData/Provisioning Profiles')];
    let found = false, health = false;
    for (const d of dirs) {
      if (!fs.existsSync(d)) continue;
      for (const f of fs.readdirSync(d)) {
        if (!/\.(mobileprovision|provisionprofile)$/.test(f)) continue;
        let xml = '';
        try { xml = execSync(`security cms -D -i "${path.join(d, f)}"`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { continue; }
        if (!xml.includes(`.${WATCH_ID}</string>`)) continue;
        found = true; if (xml.includes('com.apple.developer.healthkit')) health = true;
      }
    }
    if (!found) return `no App Store provisioning profile for ${WATCH_ID} yet`;
    if (!health) return `the profile for ${WATCH_ID} does not include HealthKit`;
    return '';
  };
  const watchSkip = watchProfile();
  if (watchSkip) console.log(`\n⚠️  Apple Watch app NOT included in this build: ${watchSkip}.\n   The iPhone app builds as usual. See APPLE_WATCH.md to turn it on.\n`);
  else console.log(`Apple Watch app will be included (${WATCH_ID})`);
  process.env.WATCH_APP = watchSkip ? '0' : '1';
  // 4c. HealthKit permission requests from the watch app are shown on the iPhone
  {
    const adP = 'ios/App/App/AppDelegate.swift';
    let a = read(adP);
    if (!a.includes('applicationShouldRequestHealthAuthorization')) {
      if (!a.includes('import HealthKit')) a = a.replace('import UIKit', 'import UIKit\nimport HealthKit');
      a = a.replace(/\n\}\s*$/, `

    func applicationShouldRequestHealthAuthorization(_ application: UIApplication) {
        HKHealthStore().handleAuthorizationForExtension { _, _ in }
    }
}
`);
      write(adP, a);
    }
  }
  const sbPath = 'ios/App/App/Base.lproj/Main.storyboard';
  {
    // Point the app's main screen at MainViewController (it registers Dialed's own plugins).
    // Match the tag whatever order its attributes are in, and say so if it can't be found.
    let sb = read(sbPath);
    if (!sb.includes('customClass="MainViewController"')) {
      const before = sb;
      sb = sb.replace(/<viewController\b[^>]*customClass="CAPBridgeViewController"[^>]*>/, (tag) =>
        tag.replace(/\s*customModuleProvider="[^"]*"/, '')
           .replace(/customClass="CAPBridgeViewController"/, 'customClass="MainViewController"')
           .replace(/customModule="Capacitor"/, 'customModule="App" customModuleProvider="target"'));
      if (sb === before) console.warn('WARNING: Main.storyboard has no CAPBridgeViewController; Dialed plugins rely on capacitor.config.json instead');
      write(sbPath, sb);
    }
  }
  // 4b. push notifications: hand the device token to Capacitor's push plugin
  const adPath = 'ios/App/App/AppDelegate.swift';
  let ad = read(adPath);
  if (!ad.includes('capacitorDidRegisterForRemoteNotifications')) {
    ad = ad.replace(/\n\}\s*$/, `

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
}
`);
    write(adPath, ad);
  }
  // 4c. Meta SDK: start it in AppDelegate at launch, as Meta documents. Started any later (e.g. in a plugin),
  //     it misses the launch and app-open events. DialedMetaPlugin only starts it if this patch didn't apply.
  if (process.env.META_SDK === '1') {
    let ad2 = read(adPath);
    if (!ad2.includes('dialedMetaStartedEarly')) {
      const before = ad2;
      if (!/import FacebookCore/.test(ad2)) ad2 = ad2.replace(/import Capacitor\n/, 'import Capacitor\nimport FacebookCore\n');
      ad2 = ad2.replace(/(didFinishLaunchingWithOptions launchOptions: \[UIApplication\.LaunchOptionsKey ?: ?Any\]\?\) -> Bool \{\n)/,
        '$1        ApplicationDelegate.shared.application(application, didFinishLaunchingWithOptions: launchOptions)\n        dialedMetaStartedEarly = true\n');
      if (ad2 === before || !ad2.includes('dialedMetaStartedEarly')) console.warn('WARNING: could not add Meta SDK start to AppDelegate; DialedMetaPlugin will start it instead');
      else { write(adPath, ad2); console.log('Meta SDK starts in AppDelegate at launch'); }
    }
  }
  try { execSync('gem list -i xcodeproj', { stdio: 'ignore' }); } catch { run('gem install xcodeproj --user-install'); }
  run(`APP_VERSION=${VERSION} WATCH_APP=${process.env.WATCH_APP} ruby scripts/ios-project.rb`);
}

if (platform === 'android') {
  // 3. permissions
  const manPath = 'android/app/src/main/AndroidManifest.xml';
  let man = read(manPath);
  const adds = read('native/android/AndroidManifest-additions.xml').replace(/<!--[\s\S]*?-->/g, '');
  const lines = adds.match(/<uses-(permission|feature)[^>]*\/>/g) || [];
  const missing = lines.filter((l) => !man.includes(l.match(/android:name="([^"]+)"/)[1] + '"'));
  if (missing.length) man = man.replace(/(\s*)<application/, `\n    ${missing.join('\n    ')}\n$1<application`);
  write(manPath, man);

  // 4. version + release signing from Codemagic's keystore (CM_KEYSTORE_* variables)
  const gPath = 'android/app/build.gradle';
  let g = read(gPath);
  g = g.replace(/versionCode \d+/, `versionCode ${BUILD}`).replace(/versionName "[^"]*"/, `versionName "${VERSION}"`);
  if (!g.includes('signingConfigs {')) {
    g = g.replace(/android \{/, `android {
    signingConfigs {
        release {
            if (System.getenv("CM_KEYSTORE_PATH")) {
                storeFile file(System.getenv("CM_KEYSTORE_PATH"))
                storePassword System.getenv("CM_KEYSTORE_PASSWORD")
                keyAlias System.getenv("CM_KEY_ALIAS")
                keyPassword System.getenv("CM_KEY_PASSWORD")
            }
        }
    }`);
    g = g.replace(/buildTypes \{\s*release \{/, (m) => m + '\n            signingConfig signingConfigs.release');
  }
  write(gPath, g);
}

// 5. copy www/ and plugins into the native project
run(`npx cap sync ${platform}`);

// 6. iOS: also list Dialed's own plugins in the generated plugin list, so Capacitor loads them
//    even if the storyboard change above didn't take (cap sync rewrites this file, so do it after).
if (platform === 'ios') {
  const cfgPath = 'ios/App/App/capacitor.config.json';
  if (fs.existsSync(path.join(root, cfgPath))) {
    const cfg = JSON.parse(read(cfgPath));
    const list = Array.isArray(cfg.packageClassList) ? cfg.packageClassList : [];
    for (const c of ['DialedLivePlugin', 'DialedHealthPlugin', 'DialedWatchPlugin', 'DialedMetaPlugin', 'DialedApplePlugin', 'DialedScanPlugin']) if (!list.includes(c)) list.push(c);
    cfg.packageClassList = list;
    write(cfgPath, JSON.stringify(cfg, null, '\t') + '\n');
    console.log('Dialed plugins listed in capacitor.config.json: ' + list.filter(c => c.startsWith('Dialed')).join(', '));
  } else console.warn('WARNING: ' + cfgPath + ' not found');
}
console.log(`${platform} project ready (version ${VERSION}, build ${BUILD})`);
