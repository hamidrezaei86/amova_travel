// Amova Travel's web view controller: registers Amova Travel's own native plugins with Capacitor.
import UIKit
import Capacitor

class AmovaViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(LiveActivityPlugin())
    }
}
