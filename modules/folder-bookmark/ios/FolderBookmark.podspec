Pod::Spec.new do |s|
  s.name           = 'FolderBookmark'
  s.version        = '1.0.0'
  s.summary        = 'Persistent security-scoped access to a user-picked folder (iOS/iPadOS)'
  s.description    = 'Lets Lessonbook keep syncing to a folder (iCloud Drive, Dropbox, ...) across app launches.'
  s.license        = { :type => 'MIT' }
  s.author         = 'Lessonbook'
  s.homepage       = 'https://github.com/lessonbook/lessonbook'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,swift}'
end
