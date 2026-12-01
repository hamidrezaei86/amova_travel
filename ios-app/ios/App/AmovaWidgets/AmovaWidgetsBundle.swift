import WidgetKit
import SwiftUI

@main
struct AmovaWidgetsBundle: WidgetBundle {
    var body: some Widget {
        AmovaNavLiveActivity()   // the extension needs iOS 16.2+
    }
}
