import SwiftUI
import Foundation
import UIKit
import MapKit

private struct AtlasCountry: Decodable, Identifiable {
    let id: String
    let name: String
    let iso2: String
    let lat: Double
    let lon: Double
    let region: String
    let aliases: String
}

private struct AtlasLayer: Decodable, Identifiable {
    let name: String
    let heading: String
    let metric: String
    let question: String
    let drivers: [String]
    let color: String
    let kind: String
    var id: String { name }
    var mapColor: Color {
        guard color.count == 7, color.hasPrefix("#"), let rgb = UInt32(color.dropFirst(), radix: 16) else {
            return Color(red: 37.0 / 255, green: 70.0 / 255, blue: 216.0 / 255)
        }
        return Color(red: Double((rgb >> 16) & 255) / 255,
                     green: Double((rgb >> 8) & 255) / 255,
                     blue: Double(rgb & 255) / 255)
    }
    var symbol: String {
        let name: String
        switch kind {
        case "choropleth": name = "chart.line.uptrend.xyaxis"
        case "bubble": name = "pills"
        case "diamond": name = "stethoscope"
        case "bar": name = "creditcard"
        case "network": name = "shippingbox"
        case "square": name = "checkmark.shield"
        case "rings": name = "testtube.2"
        case "risk": name = "exclamationmark.triangle"
        default: name = "globe"
        }
        return UIImage(systemName: name) == nil ? "globe" : name
    }
}

private struct AtlasCatalog: Decodable {
    let countries: [AtlasCountry]
    let therapies: [String]
    let layers: [AtlasLayer]
    static func load() -> Self? {
        guard let url = Bundle.main.url(forResource: "AtlasV3Catalog", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }
}

private struct AtlasShape {
    let id: String
    let polygons: [[[[Double]]]]
    static func load() -> [Self] {
        guard let url = Bundle.main.url(forResource: "AtlasV3Geography", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let entries = (try? JSONSerialization.jsonObject(with: data)) as? [[Any]] else { return [] }
        return entries.compactMap { entry in
            guard entry.count == 3, let id = entry[0] as? String,
                  let polygons = entry[2] as? [[[[Double]]]] else { return nil }
            return Self(id: id, polygons: polygons)
        }
    }
}

struct AtlasV3View: View {
    private let catalog = AtlasCatalog.load()
    private let shapes = AtlasShape.load()
    @State private var countryID = "GBR"
    @State private var countryQuery = ""
    @State private var therapyQuery = ""
    @State private var therapy = "All therapeutic areas"
    @State private var layerIndex = 0
    @State private var zoom = 1.0
    @State private var showCountries = false
    @State private var showTherapies = false
    @State private var hypothesis = ""
    @State private var nextAction = ""
    @State private var reviewed = Set<String>()
    @State private var night = false
    @State private var overlay = true
    @State private var appleMapsOpen = false
    #if canImport(GoogleMaps)
    @State private var embeddedMaps = false
    #endif
    @Environment(\.openURL) private var openURL
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    private let accent = NovaTheme.accent

    var body: some View {
        ScrollView {
            if let catalog, let country = catalog.countries.first(where: { $0.id == countryID }),
               catalog.layers.indices.contains(layerIndex) {
                let layer = catalog.layers[layerIndex]
                VStack(alignment: .leading, spacing: 16) {
                    Text("ATLAS / GLOBAL HEALTHCARE INTELLIGENCE").font(.caption.weight(.semibold)).foregroundStyle(accent)
                    Text("The world, in perspective.").font(.largeTitle.bold())
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    Text("MAPS EDITION · Evidence-only research. No verified global market metrics or live pharmaceutical feeds.").font(.subheadline).foregroundStyle(.secondary)
                    Button { showCountries = true } label: {
                        VStack(alignment: .leading) {
                            Text("Country or territory · \(catalog.countries.count)").font(.caption).foregroundStyle(.secondary)
                            Text(country.name).font(.title3.weight(.semibold))
                                .novaLabelChange(country.id)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(NovaSelectionStyle())
                    Button { showTherapies = true } label: {
                        VStack(alignment: .leading) {
                            Text("Therapeutic area · \(catalog.therapies.count)").font(.caption).foregroundStyle(.secondary)
                            Text(therapy).font(.headline).novaLabelChange(therapy)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(NovaSelectionStyle())
                    Picker("Intelligence layer", selection: $layerIndex) {
                        ForEach(catalog.layers.indices, id: \.self) { index in
                            Label(catalog.layers[index].name, systemImage: catalog.layers[index].symbol).tag(index)
                        }
                    }.pickerStyle(.menu)
                    map(country: country, layer: layer)
                    let controls = typeSize.isAccessibilitySize
                        ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout())
                    controls {
                        Button("Zoom out") { zoom = max(1, zoom / 1.5) }
                        Button("World") { zoom = 1 }
                        Button("Zoom in") { zoom = min(12, zoom * 1.5) }
                    }.buttonStyle(.bordered)
                    controls {
                        Toggle("Night", isOn: $night)
                        Toggle("Overlay", isOn: $overlay)
                    }.toggleStyle(.button)
                    Button("Market detail") { zoom = 4 }.buttonStyle(.bordered)
                    Button("Explore in Apple Maps · Satellite & 3D") { appleMapsOpen = true }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("novapharm.atlas.apple-imagery")
                        .sheet(isPresented: $appleMapsOpen) {
                            AtlasAppleImagerySheet(name: country.name, latitude: country.lat, longitude: country.lon)
                        }
                    Button("Explore in Google Maps") {
                        var target = URLComponents(string: "https://www.google.com/maps/search/")
                        target?.queryItems = [URLQueryItem(name: "api", value: "1"), URLQueryItem(name: "query", value: "\(country.lat),\(country.lon)")]
                        if let url = target?.url { openURL(url) }
                    }.buttonStyle(.bordered)
                    #if canImport(GoogleMaps)
                    Button("Open embedded Google Maps") { embeddedMaps = true }.buttonStyle(.bordered)
                    .sheet(isPresented: $embeddedMaps) {
                        AtlasGoogleMapsSheet(name: country.name, latitude: country.lat, longitude: country.lon)
                    }
                    #endif
                    Text("External Maps opens the public country reference coordinate only. No device location requested.").font(.caption).foregroundStyle(.secondary)
                    Text("Natural Earth · equal-sized scope markers identify selection, not observed values or measured intensity.").font(.caption).foregroundStyle(.secondary)
                    Divider()
                    Label(layer.name.uppercased(), systemImage: layer.symbol).font(.caption.weight(.semibold)).symbolRenderingMode(.monochrome).foregroundStyle(accent)
                    Text(layer.heading).font(.title2.weight(.semibold))
                        .accessibilityAddTraits(.isHeader)
                        .novaLabelChange(layerIndex)
                    Text(layer.question).novaLabelChange(layerIndex)
                    Text("\(layer.metric): Not available").font(.headline)
                    Text("Accepted comparable observations are required before displaying a score or forecast.").foregroundStyle(.secondary)
                    ForEach(layer.drivers, id: \.self) { driver in
                        Label(driver + " · evidence required", systemImage: "circle")
                    }
                    Divider()
                    Text("Analytical readiness").font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
                    Text("Requirements for \(layer.metric); this offline view cannot certify any stage.").font(.caption).foregroundStyle(.secondary)
                    VStack(alignment: .leading, spacing: 0) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Source & rights").font(.subheadline.weight(.semibold))
                            Text("Exact publisher, version and permitted purpose").font(.caption).foregroundStyle(.secondary)
                            Text("Not verified").font(.caption.weight(.medium)).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10)
                        Divider()
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Comparable observations").font(.subheadline.weight(.semibold))
                            Text("Canonical identity, geography, period and unit").font(.caption).foregroundStyle(.secondary)
                            Text("Not verified").font(.caption.weight(.medium)).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10)
                        Divider()
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Reproducible measure").font(.subheadline.weight(.semibold))
                            Text("Approved calculation, denominator and provenance").font(.caption).foregroundStyle(.secondary)
                            Text("Not verified").font(.caption.weight(.medium)).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10)
                        Divider()
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Forecast validation").font(.subheadline.weight(.semibold))
                            Text("Accepted time series, backtest and uncertainty").font(.caption).foregroundStyle(.secondary)
                            Text("Not verified").font(.caption.weight(.medium)).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10)

                    }.padding(.horizontal, 12).background(.thinMaterial, in: RoundedRectangle(cornerRadius: 12))
                    Divider()
                    Text("PANDORA / DECISION WORKSPACE").font(.caption).foregroundStyle(accent)
                    Text("From insight to conviction.").font(.title2.weight(.semibold))
                    Text("01 / Frame").font(.headline)
                    TextField("Working hypothesis", text: $hypothesis, axis: .vertical).textFieldStyle(.roundedBorder)
                    Text("02 / Investigate").font(.headline)
                    ForEach(layer.drivers, id: \.self) { driver in
                        Button {
                            if reviewed.contains(driver) { reviewed.remove(driver) } else { reviewed.insert(driver) }
                        } label: {
                            Label(driver, systemImage: reviewed.contains(driver) ? "checkmark.circle.fill" : "circle")
                                .novaLabelChange(reviewed.contains(driver), transition: .symbolEffect(.replace))
                        }
                            .buttonStyle(NovaSelectionStyle())
                            .accessibilityAddTraits(reviewed.contains(driver) ? .isSelected : [])
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Research review progress").font(.subheadline.weight(.semibold)).accessibilityAddTraits(.isHeader)
                        ProgressView(value: Double(reviewed.count), total: Double(max(1, layer.drivers.count)))
                            .accessibilityLabel("Local research review progress")
                            .animation(reduceMotion ? nil : .smooth(duration: 0.2), value: reviewed.count)
                        Text("\(reviewed.count) / \(layer.drivers.count) self-reviewed topics · not verified evidence").font(.caption)
                            .monospacedDigit()
                            .novaLabelChange(reviewed.count, transition: .numericText())
                        Text("\(layer.drivers.count - reviewed.count) not yet self-reviewed. All \(layer.drivers.count) topics still require accepted evidence.").font(.caption).foregroundStyle(.secondary)
                    }.padding(12).frame(maxWidth: .infinity, alignment: .leading)
                        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 12))
                    Text("03 / Decide · Evidence not admitted").font(.headline)
                    TextField("Next action", text: $nextAction, axis: .vertical).textFieldStyle(.roundedBorder)
                    Text("Local in-memory research notes only. Not a recommendation or saved dossier.").font(.caption).foregroundStyle(.secondary)
                }
                .frame(maxWidth: 720, alignment: .leading)
                .padding(20)
                .onChange(of: countryID) { _, _ in resetDecision() }
                .onChange(of: therapy) { _, _ in resetDecision() }
                .onChange(of: layerIndex) { _, _ in resetDecision() }
                .sheet(isPresented: $showCountries) {
                    NavigationStack {
                        List(catalog.countries.filter { countryQuery.isEmpty || ($0.name + " " + $0.id + " " + $0.iso2 + " " + $0.aliases).localizedCaseInsensitiveContains(countryQuery) }) { item in
                            Button(item.name + " · " + item.iso2) { countryID = item.id; showCountries = false }
                        }.searchable(text: $countryQuery, prompt: "Country, code or alias").navigationTitle("Select market")
                            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { showCountries = false } } }
                    }
                }
                .sheet(isPresented: $showTherapies) {
                    NavigationStack {
                        List(catalog.therapies.filter { therapyQuery.isEmpty || $0.localizedCaseInsensitiveContains(therapyQuery) }, id: \.self) { item in
                            Button(item) { therapy = item; showTherapies = false }
                        }.searchable(text: $therapyQuery, prompt: "Therapy, ATC or device").navigationTitle("Therapeutic area")
                            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { showTherapies = false } } }
                    }
                }
            } else {
                ContentUnavailableView("Atlas catalogue unavailable", systemImage: "map", description: Text("The offline research assets could not be loaded."))
            }
        }
        .background(NovaTheme.background)
        .navigationTitle("Atlas")
    }

    private func resetDecision() { hypothesis = ""; nextAction = ""; reviewed.removeAll() }

    private func map(country: AtlasCountry, layer: AtlasLayer) -> some View {
        Canvas { context, size in
            let scale = min(size.width / 360, size.height / 180) * zoom
            let centerLon = zoom == 1 ? 0 : country.lon
            let centerLat = zoom == 1 ? 0 : country.lat
            func project(_ lon: Double, _ lat: Double) -> CGPoint {
                CGPoint(x: size.width / 2 + (lon - centerLon) * scale, y: size.height / 2 - (lat - centerLat) * scale)
            }
            for shape in shapes {
                var path = Path()
                for polygon in shape.polygons {
                    for ring in polygon {
                        for (index, coordinate) in ring.enumerated() where coordinate.count == 2 {
                            let point = project(coordinate[0], coordinate[1])
                            if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
                        }
                        path.closeSubpath()
                    }
                }
                let selected = shape.id == country.id
                context.fill(path, with: .color(overlay && selected && layer.kind == "choropleth" ? layer.mapColor : (night ? Color(red: 0.22, green: 0.29, blue: 0.36) : Color(red: 0.80, green: 0.84, blue: 0.80))), style: FillStyle(eoFill: true))
                context.stroke(path, with: .color(overlay && selected ? layer.mapColor : (night ? .gray : .white)), lineWidth: selected ? 1.5 : 0.5)
            }
            let point = project(country.lon, country.lat)
            let marker = scopeMarker(kind: layer.kind, at: point)
            if overlay { context.stroke(marker, with: .color(layer.mapColor), lineWidth: 2) }
        }.frame(height: 280).background(night ? Color(red: 0.08, green: 0.14, blue: 0.21) : Color(red: 0.91, green: 0.94, blue: 0.96)).clipShape(RoundedRectangle(cornerRadius: 12))
            .accessibilityLabel("Country reference map. Selected: " + country.name + ". Layer: " + layer.name + ". Not a measured value.")
    }

    private func scopeMarker(kind: String, at p: CGPoint) -> Path {
        let r: CGFloat = 9
        var marker = Path()
        func polygon(_ points: [(CGFloat, CGFloat)]) {
            guard let first = points.first else { return }
            marker.move(to: CGPoint(x: p.x + first.0 * r, y: p.y + first.1 * r))
            for (x, y) in points.dropFirst() {
                marker.addLine(to: CGPoint(x: p.x + x * r, y: p.y + y * r))
            }
            marker.closeSubpath()
        }
        func ring(_ radius: CGFloat) {
            marker.addEllipse(in: CGRect(x: p.x-radius, y: p.y-radius, width: radius*2, height: radius*2))
        }
        switch kind {
        case "diamond": polygon([(0,-1),(1,0),(0,1),(-1,0)])
        case "bar": marker.addRect(CGRect(x: p.x-r/2, y: p.y-r, width: r, height: r*2))
        case "square": marker.addRect(CGRect(x: p.x-r, y: p.y-r, width: r*2, height: r*2))
        case "network":
            ring(r)
            marker.move(to: CGPoint(x: p.x-r, y: p.y))
            marker.addLine(to: CGPoint(x: p.x+r, y: p.y))
            marker.move(to: CGPoint(x: p.x, y: p.y-r))
            marker.addLine(to: CGPoint(x: p.x, y: p.y+r))
        case "rings": ring(r); ring(r/2)
        case "risk": polygon([(0,-1),(1,1),(-1,1)])
        case "bubble": ring(r)
        default: ring(r/2)
        }
        return marker
    }
}


/// Native, opt-in MapKit imagery. The offline research map remains independent.
private struct AtlasAppleImagerySheet: View {
    let name: String
    let latitude: Double
    let longitude: Double
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var active = false
    @State private var position: MapCameraPosition = .automatic
    @State private var isImagery = true

    private var coordinate: CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
    }

    private func focus(distance: CLLocationDistance, pitch: CGFloat = 0) {
        let camera = MapCameraPosition.camera(MapCamera(centerCoordinate: coordinate,
            distance: distance, heading: 0, pitch: pitch))
        if reduceMotion { position = camera }
        else { withAnimation(.easeInOut(duration: 0.8)) { position = camera } }
    }

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                if active {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("ATLAS / REFERENCE GEOGRAPHY")
                            .font(.caption2.weight(.semibold)).tracking(1.1)
                            .foregroundStyle(.secondary)
                        Text(name).font(.title2.weight(.semibold))
                            .accessibilityAddTraits(.isHeader)
                        Text(isImagery ? "Apple Maps · Satellite imagery" : "Apple Maps · Road map")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Group {
                        if isImagery {
                            mapSurface.mapStyle(.imagery(elevation: .realistic))
                        } else {
                            mapSurface.mapStyle(.standard(elevation: .realistic))
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            Button("World") { focus(distance: 14_000_000) }
                            Button("Market") { focus(distance: 750_000) }
                            Button("Local terrain") { focus(distance: 2_000, pitch: 50) }
                            Button(isImagery ? "Road map" : "Satellite") { isImagery.toggle() }
                        }.buttonStyle(.bordered)
                            .controlSize(.large)
                    }
                    Text("Apple Maps imagery and terrain availability vary by location. The marker is a public country reference coordinate, not a verified facility or analytical value.")
                        .font(.footnote).foregroundStyle(.secondary)
                } else {
                    Text("Geography, in perspective.").font(.largeTitle.weight(.semibold))
                    Text("Explore native satellite imagery, terrain and local geography. Loading imagery contacts Apple using the public reference coordinate and ordinary connection information. No device location, patient data or private research notes are requested.")
                        .foregroundStyle(.secondary)
                    Button("Load Apple Maps imagery") {
                        focus(distance: 750_000)
                        active = true
                    }.buttonStyle(.borderedProminent)
                    Spacer()
                }
            }
            .padding()
            .navigationTitle(name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
        }
    }

    private var mapSurface: some View {
        Map(position: $position) {
            Marker(name, coordinate: coordinate)
        }
        .mapControls {
            MapCompass()
            MapScaleView()
        }
        .accessibilityLabel("Apple Maps public reference imagery for " + name)
    }
}
