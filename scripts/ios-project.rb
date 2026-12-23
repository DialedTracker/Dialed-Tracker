# Adds Dialed's Swift files and Apple Health entitlement to the generated Xcode project.
# Run by setup-native.js on the Codemagic Mac (needs: gem install xcodeproj).
require 'xcodeproj'
proj_path = 'ios/App/App.xcodeproj'
project = Xcodeproj::Project.open(proj_path)
target  = project.targets.find { |t| t.name == 'App' } or abort('App target not found')
group   = project.main_group['App']
if group.respond_to?(:files)
  %w[MainViewController.swift DialedHealthPlugin.swift DialedLivePlugin.swift DialedWatchPlugin.swift DialedMetaPlugin.swift DialedScanPlugin.swift DialedApplePlugin.swift DialedActivityAttributes.swift DialedActivityIntents.swift].each do |f|
    next if group.files.any? { |r| r.path == f }
    ref = group.new_reference(f)
    target.source_build_phase.add_file_reference(ref)
  end
  group.new_reference('App.entitlements') unless group.files.any? { |r| r.path == 'App.entitlements' }
else
  # Newer Xcode layout: the App folder is synced automatically, so the copied files are already included.
  puts 'App folder is synchronized by Xcode; skipping file references'
end
target.build_configurations.each do |c|
  c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements'
  c.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = ENV.fetch('BUNDLE_ID', 'com.dialedtracker.app')
  c.build_settings['MARKETING_VERSION'] = ENV.fetch('APP_VERSION', '1.0.0')
  c.build_settings['INFOPLIST_KEY_CFBundleDisplayName'] = 'Dialed'
  c.build_settings['TARGETED_DEVICE_FAMILY'] = '1'   # iPhone only: no iPad screenshots or iPad review
end
target.add_system_framework('AuthenticationServices') unless project.frameworks_group.files.any? { |f| f.path.to_s.include?('AuthenticationServices') }
unless project.frameworks_group.files.any? { |f| f.path.to_s.include?('HealthKit') }
  target.add_system_framework('HealthKit')
end

# ---- Live Activity widget extension (Lock Screen + Dynamic Island timers) ----
EXT_NAME = 'DialedLive'
EXT_ID   = ENV.fetch('BUNDLE_ID', 'com.dialedtracker.app') + '.' + EXT_NAME
unless project.targets.any? { |t| t.name == EXT_NAME }
  ext = project.new_target(:app_extension, EXT_NAME, :ios, '16.2', nil, :swift)
  ext_group = project.main_group.new_group(EXT_NAME, EXT_NAME)
  widget_ref = ext_group.new_reference('DialedLiveWidget.swift')
  ext_group.new_reference('Info.plist')
  ext.source_build_phase.add_file_reference(widget_ref)

  # The activity description is compiled into both the app and the extension.
  attrs_ref = group.respond_to?(:files) ? group.files.find { |r| r.path == 'DialedActivityAttributes.swift' } : nil
  attrs_ref ||= ext_group.new_reference('../App/DialedActivityAttributes.swift')
  ext.source_build_phase.add_file_reference(attrs_ref)

  # Lock Screen / Dynamic Island buttons (App Intents) are compiled into both too; iOS runs them in the app.
  intents_ref = group.respond_to?(:files) ? group.files.find { |r| r.path == 'DialedActivityIntents.swift' } : nil
  intents_ref ||= ext_group.new_reference('../App/DialedActivityIntents.swift')
  ext.source_build_phase.add_file_reference(intents_ref)

  %w[WidgetKit SwiftUI ActivityKit AppIntents].each { |fw| ext.add_system_framework(fw) }

  app_build = target.build_configurations.first.build_settings
  ext.build_configurations.each do |c|
    b = c.build_settings
    b['PRODUCT_BUNDLE_IDENTIFIER'] = EXT_ID
    b['PRODUCT_NAME'] = '$(TARGET_NAME)'
    b['INFOPLIST_FILE'] = "#{EXT_NAME}/Info.plist"
    b['GENERATE_INFOPLIST_FILE'] = 'NO'
    b['MARKETING_VERSION'] = ENV.fetch('APP_VERSION', '1.0.0')
    b['CURRENT_PROJECT_VERSION'] = app_build['CURRENT_PROJECT_VERSION'] || '1'
    b['VERSIONING_SYSTEM'] = 'apple-generic'
    b['IPHONEOS_DEPLOYMENT_TARGET'] = '16.2'
    b['TARGETED_DEVICE_FAMILY'] = '1'
    b['SWIFT_VERSION'] = '5.0'
    b['SKIP_INSTALL'] = 'YES'
    b['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
    b['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
    b['ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME'] = ''
    b['CODE_SIGN_STYLE'] = 'Manual'
    b['DEVELOPMENT_TEAM'] = app_build['DEVELOPMENT_TEAM'] if app_build['DEVELOPMENT_TEAM']
  end

  # Build the extension with the app and embed it in App.app/PlugIns
  target.add_dependency(ext)
  embed = target.copy_files_build_phases.find { |ph| ph.name == 'Embed Foundation Extensions' } ||
          target.new_copy_files_build_phase('Embed Foundation Extensions')
  embed.symbol_dst_subfolder_spec = :plug_ins
  bf = embed.add_file_reference(ext.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  puts "Added #{EXT_NAME} widget extension (#{EXT_ID})"
end

# ---- Apple Watch app (heart rate during runs, walks and rides) ----
# Only added when setup-native.js found an App Store profile for the watch bundle ID with HealthKit,
# so a missing profile never breaks the iPhone build.
WATCH_NAME = 'DialedWatch'
WATCH_ID   = ENV.fetch('BUNDLE_ID', 'com.dialedtracker.app') + '.watchkitapp'
if ENV['WATCH_APP'] == '1' && !project.targets.any? { |t| t.name == WATCH_NAME }
  w = project.new_target(:application, WATCH_NAME, :watchos, '10.0', nil, :swift)
  wg = project.main_group.new_group(WATCH_NAME, WATCH_NAME)
  %w[DialedWatchApp.swift WorkoutManager.swift WatchHome.swift].each do |f|
    w.source_build_phase.add_file_reference(wg.new_reference(f))
  end
  assets = wg.new_reference('Assets.xcassets')
  w.resources_build_phase.add_file_reference(assets)
  wg.new_reference('Info.plist')
  wg.new_reference('DialedWatch.entitlements')
  %w[SwiftUI HealthKit WatchConnectivity].each { |fw| w.add_system_framework(fw) }

  app_build = target.build_configurations.first.build_settings
  w.build_configurations.each do |c|
    b = c.build_settings
    b['PRODUCT_BUNDLE_IDENTIFIER'] = WATCH_ID
    b['PRODUCT_NAME'] = 'Dialed'
    b['SDKROOT'] = 'watchos'
    b['WATCHOS_DEPLOYMENT_TARGET'] = '10.0'
    b['TARGETED_DEVICE_FAMILY'] = '4'
    b['SWIFT_VERSION'] = '5.0'
    b['INFOPLIST_FILE'] = "#{WATCH_NAME}/Info.plist"
    b['GENERATE_INFOPLIST_FILE'] = 'YES'
    b['INFOPLIST_KEY_CFBundleDisplayName'] = 'Dialed'
    b['INFOPLIST_KEY_WKApplication'] = 'YES'
    b['INFOPLIST_KEY_WKCompanionAppBundleIdentifier'] = ENV.fetch('BUNDLE_ID', 'com.dialedtracker.app')
    b['INFOPLIST_KEY_NSHealthShareUsageDescription'] = 'DIALED reads your heart rate during runs, walks and rides.'
    b['INFOPLIST_KEY_NSHealthUpdateUsageDescription'] = 'Dialed records your run, walk or ride as a workout.'
    b['INFOPLIST_KEY_UISupportedInterfaceOrientations'] = 'UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown'
    b['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon'
    b['ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME'] = ''
    b['CODE_SIGN_ENTITLEMENTS'] = "#{WATCH_NAME}/DialedWatch.entitlements"
    b['MARKETING_VERSION'] = ENV.fetch('APP_VERSION', '1.0.0')
    b['CURRENT_PROJECT_VERSION'] = app_build['CURRENT_PROJECT_VERSION'] || '1'
    b['VERSIONING_SYSTEM'] = 'apple-generic'
    b['SKIP_INSTALL'] = 'YES'
    b['ENABLE_PREVIEWS'] = 'NO'
    b['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks']
    b['CODE_SIGN_STYLE'] = 'Manual'
    b['DEVELOPMENT_TEAM'] = app_build['DEVELOPMENT_TEAM'] if app_build['DEVELOPMENT_TEAM']
  end

  # Build the watch app with the iPhone app and embed it in App.app/Watch
  target.add_dependency(w)
  embed = target.copy_files_build_phases.find { |ph| ph.name == 'Embed Watch Content' } ||
          target.new_copy_files_build_phase('Embed Watch Content')
  embed.symbol_dst_subfolder_spec = :products_directory
  embed.dst_path = '$(CONTENTS_FOLDER_PATH)/Watch'
  bf = embed.add_file_reference(w.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  puts "Added #{WATCH_NAME} Apple Watch app (#{WATCH_ID})"
end

# ---- Meta SDK (FacebookCore) for ads measurement ----
# Only when setup-native.js found the Meta app ID and client token (META_SDK=1).
if ENV['META_SDK'] == '1'
  %w[AppTrackingTransparency AdSupport].each { |fw| target.add_system_framework(fw) }
  url = 'https://github.com/facebook/facebook-ios-sdk'
  pkg = project.root_object.package_references.find { |r| r.respond_to?(:repositoryURL) && r.repositoryURL == url }
  unless pkg
    pkg = project.new(Xcodeproj::Project::Object::XCRemoteSwiftPackageReference)
    pkg.repositoryURL = url
    pkg.requirement = { 'kind' => 'upToNextMajorVersion', 'minimumVersion' => '18.0.0' }
    project.root_object.package_references << pkg
  end
  unless target.package_product_dependencies.any? { |d| d.product_name == 'FacebookCore' }
    dep = project.new(Xcodeproj::Project::Object::XCSwiftPackageProductDependency)
    dep.package = pkg
    dep.product_name = 'FacebookCore'
    target.package_product_dependencies << dep
    bf = project.new(Xcodeproj::Project::Object::PBXBuildFile)
    bf.product_ref = dep
    target.frameworks_build_phase.files << bf
  end
  puts 'Added Meta SDK (FacebookCore)'
end

project.save
puts 'Xcode project updated'
