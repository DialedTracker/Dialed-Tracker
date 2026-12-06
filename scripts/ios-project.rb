# Adds Dialed's Swift files and Apple Health entitlement to the generated Xcode project.
# Run by setup-native.js on the Codemagic Mac (needs: gem install xcodeproj).
require 'xcodeproj'
proj_path = 'ios/App/App.xcodeproj'
project = Xcodeproj::Project.open(proj_path)
target  = project.targets.find { |t| t.name == 'App' } or abort('App target not found')
group   = project.main_group['App']
if group.respond_to?(:files)
  %w[MainViewController.swift DialedHealthPlugin.swift].each do |f|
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
project.save
puts 'Xcode project updated'
