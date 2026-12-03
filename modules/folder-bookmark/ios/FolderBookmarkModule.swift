import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

/// Security-scoped folder access that survives app restarts.
///
/// expo-file-system's directory picker only grants access for the current session. Here the picked
/// folder is stored as a bookmark (base64) by JS; `resolveBookmark` turns it back into a URL and
/// starts security-scoped access. All reads and writes go through NSFileCoordinator, which is what
/// iCloud Drive, Dropbox and friends (file providers) expect, and which downloads evicted iCloud files on demand.
public final class FolderBookmarkModule: Module {
  private var pickerDelegate: PickerDelegate?
  /// Roots whose security-scoped access we started; kept open for the lifetime of the app.
  private var accessed: [String: URL] = [:]

  public func definition() -> ModuleDefinition {
    Name("FolderBookmark")

    AsyncFunction("pickFolder") { (promise: Promise) in
      guard self.pickerDelegate == nil else {
        promise.reject(fail("A folder picker is already open"))
        return
      }
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject(fail("No view controller to present the folder picker"))
        return
      }
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.folder], asCopy: false)
      let delegate = PickerDelegate { [weak self] url in
        self?.pickerDelegate = nil
        guard let url else {
          promise.resolve(nil)
          return
        }
        // The picker grants access for this session; the bookmark makes it permanent.
        guard url.startAccessingSecurityScopedResource() else {
          promise.reject(fail("Access to the folder was denied"))
          return
        }
        do {
          let data = try url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil)
          self?.accessed[url.absoluteString] = url
          promise.resolve(["bookmark": data.base64EncodedString(), "uri": url.absoluteString, "name": url.lastPathComponent])
        } catch {
          url.stopAccessingSecurityScopedResource()
          promise.reject(fail("Could not remember the folder: \(error.localizedDescription)"))
        }
      }
      self.pickerDelegate = delegate
      picker.delegate = delegate
      picker.presentationController?.delegate = delegate
      presenter.present(picker, animated: true)
    }.runOnQueue(.main)

    /// Start access to a remembered folder. `stale` = iOS moved/renamed it; `bookmark` is then a refreshed one to store.
    AsyncFunction("resolveBookmark") { (bookmark: String) -> [String: Any] in
      guard let data = Data(base64Encoded: bookmark) else { throw fail("Invalid bookmark") }
      var stale = false
      let url = try URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
      if self.accessed[url.absoluteString] == nil {
        guard url.startAccessingSecurityScopedResource() else { throw fail("Access to the folder was denied") }
        self.accessed[url.absoluteString] = url
      }
      var fresh = bookmark
      if stale { fresh = try url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil).base64EncodedString() }
      return ["uri": url.absoluteString, "stale": stale, "bookmark": fresh]
    }

    /// Create (if needed) and return `<folder>/<name>/`.
    AsyncFunction("ensureSubfolder") { (uri: String, name: String) -> String in
      guard let parent = URL(string: uri) else { throw fail("Invalid folder") }
      let sub = parent.appendingPathComponent(name, isDirectory: true)
      try coordinate(writing: sub) { url in
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
      }
      return sub.absoluteString
    }

    /// Files in a folder with a change marker. iCloud placeholders (".x.icloud") are reported under
    /// their real name and queued for download.
    AsyncFunction("listFiles") { (uri: String) -> [[String: String]] in
      guard let dir = URL(string: uri) else { throw fail("Invalid folder") }
      let items = try FileManager.default.contentsOfDirectory(
        at: dir, includingPropertiesForKeys: [.contentModificationDateKey, .fileSizeKey], options: [])
      return items.map { item in
        let name = item.lastPathComponent
        if name.hasPrefix("."), name.hasSuffix(".icloud") {
          try? FileManager.default.startDownloadingUbiquitousItem(at: item)
          return ["name": String(name.dropFirst().dropLast(".icloud".count)), "version": "icloud"]
        }
        let values = try? item.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey])
        let ms = Int((values?.contentModificationDate?.timeIntervalSince1970 ?? 0) * 1000)
        return ["name": name, "version": "\(ms):\(values?.fileSize ?? 0)"]
      }
    }

    AsyncFunction("readText") { (uri: String, name: String) -> String in
      guard let dir = URL(string: uri) else { throw fail("Invalid folder") }
      var text = ""
      try coordinate(reading: dir.appendingPathComponent(name)) { url in
        text = try String(contentsOf: url, encoding: .utf8)
      }
      return text
    }

    AsyncFunction("writeText") { (uri: String, name: String, text: String) in
      guard let dir = URL(string: uri) else { throw fail("Invalid folder") }
      try coordinate(writing: dir.appendingPathComponent(name)) { url in
        try Data(text.utf8).write(to: url, options: .atomic)
      }
    }
  }
}

private func fail(_ message: String) -> Exception {
  Exception(name: "FolderBookmark", description: message)
}

private func coordinate(reading url: URL, _ body: (URL) throws -> Void) throws {
  var coordinationError: NSError?
  var bodyError: Error?
  NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordinationError) { u in
    do { try body(u) } catch { bodyError = error }
  }
  if let e = coordinationError ?? bodyError { throw e }
}

private func coordinate(writing url: URL, _ body: (URL) throws -> Void) throws {
  var coordinationError: NSError?
  var bodyError: Error?
  NSFileCoordinator().coordinate(writingItemAt: url, options: .forReplacing, error: &coordinationError) { u in
    do { try body(u) } catch { bodyError = error }
  }
  if let e = coordinationError ?? bodyError { throw e }
}

private final class PickerDelegate: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private let done: (URL?) -> Void
  init(done: @escaping (URL?) -> Void) { self.done = done }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { done(urls.first) }
  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { done(nil) }
  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { done(nil) }
}
