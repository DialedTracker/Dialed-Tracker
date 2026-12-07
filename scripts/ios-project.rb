# Adds Dialed's Swift files and Apple Health entitlement to the generated Xcode project.
# Run by setup-native.js on the Codemagic Mac (needs: gem install xcodeproj).
require 'xcodeproj'
proj_path = 'ios/App/App.xcodeproj'
project = Xcodeproj::Project.open(proj_path)
target  = project.targets.find { |t| t.name == 'App' } or abort('App target not found')
group   = project.main_group['App']
if group.respond_to?(:files)
  %w[MainViewController.swift DialedHealthPlugin.swift DialedLivePlugin.swift DialedActivityAttributes.swift].each do |f|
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

  %w[WidgetKit SwiftUI ActivityKit].each { |fw| ext.add_system_framework(fw) }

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

project.save
puts 'Xcode project updated'
