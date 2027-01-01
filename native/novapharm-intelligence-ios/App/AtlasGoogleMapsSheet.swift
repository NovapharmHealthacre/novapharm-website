#if canImport(GoogleMaps)
import SwiftUI
import GoogleMaps
import CoreLocation

@MainActor private enum AtlasGoogleMapsService {
    static let ready: Bool = {
        guard let key = Bundle.main.object(forInfoDictionaryKey: "NovaAtlasGoogleMapsKey") as? String,
              key.hasPrefix("AIza"), key.count >= 30 else { return false }
        return GMSServices.provideAPIKey(key)
    }()
}

struct AtlasGoogleMapsSheet: View {
    let name: String
    let latitude: Double
    let longitude: Double
    @Environment(\.dismiss) private var dismiss
    @State private var active = false
    @State private var hybrid = true

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                Text("Public reference imagery only. No device location or private pharmaceutical data.").font(.caption).padding(.horizontal)
                if active {
                    if AtlasGoogleMapsService.ready {
                        VStack(alignment: .leading, spacing: 5) {
                            Text("ATLAS / REFERENCE GEOGRAPHY").font(.caption2.weight(.semibold)).tracking(1.1).foregroundStyle(.secondary)
                            Text(name).font(.title2.weight(.semibold)).accessibilityAddTraits(.isHeader)
                            Toggle("Satellite imagery", isOn: $hybrid)
                            Text(hybrid ? "Satellite and roads" : "Road map").font(.caption).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal)
                        AtlasGoogleMapsSurface(name: name, latitude: latitude, longitude: longitude, hybrid: hybrid)
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .clipShape(RoundedRectangle(cornerRadius: 16))
                            .padding(.horizontal)
                        Text("If imagery is unavailable, close this view and use the independent Atlas map.").font(.caption).padding(.horizontal)
                    } else {
                        ContentUnavailableView("Native Maps not configured", systemImage: "map", description: Text("A restricted iOS Maps API key is required. Return to the offline Atlas."))
                    }
                } else {
                    Button("Load Google Maps") { active = true }.buttonStyle(.borderedProminent)
                    Spacer()
                }
            }.navigationTitle(name).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
        }
    }
}

private struct AtlasGoogleMapsSurface: UIViewRepresentable {
    let name: String
    let latitude: Double
    let longitude: Double
    let hybrid: Bool

    func makeUIView(context: Context) -> GMSMapView {
        let options = GMSMapViewOptions()
        options.camera = GMSCameraPosition(latitude: latitude, longitude: longitude, zoom: 5)
        let map = GMSMapView(options: options)
        map.isMyLocationEnabled = false
        map.settings.myLocationButton = false
        map.settings.compassButton = true
        map.mapType = hybrid ? .hybrid : .normal
        let marker = GMSMarker(position: CLLocationCoordinate2D(latitude: latitude, longitude: longitude))
        marker.title = name
        marker.snippet = "Public reference coordinate, not an observed value"
        marker.map = map
        return map
    }
    func updateUIView(_ map: GMSMapView, context: Context) {
        map.mapType = hybrid ? .hybrid : .normal
    }
}
#endif
