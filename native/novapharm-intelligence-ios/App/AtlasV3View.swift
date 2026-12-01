import SwiftUI
import Foundation
import UIKit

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
    private let accent = Color(red: 37.0 / 255, green: 70.0 / 255, blue: 216.0 / 255)

    var body: some View {
        ScrollView {
            if let catalog, let country = catalog.countries.first(where: { $0.id == countryID }),
               catalog.layers.indices.contains(layerIndex) {
                let layer = catalog.layers[layerIndex]
                VStack(alignment: .leading, spacing: 18) {
                    Text("ATLAS / GLOBAL HEALTHCARE INTELLIGENCE").font(.caption.weight(.semibold)).foregroundStyle(accent)
                    Text("Intelligence, in perspective.").font(.largeTitle.weight(.semibold))
                    Text("Research preview · No verified global market metrics or live pharmaceutical feeds.").font(.subheadline).foregroundStyle(.secondary)
                    Button { showCountries = true } label: {
                        VStack(alignment: .leading) {
                            Text("Country or territory · \(catalog.countries.count)").font(.caption).foregroundStyle(.secondary)
                            Text(country.name).font(.title3.weight(.medium))
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.bordered)
                    Button { showTherapies = true } label: {
                        VStack(alignment: .leading) {
                            Text("Therapeutic area · \(catalog.therapies.count)").font(.caption).foregroundStyle(.secondary)
                            Text(therapy)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                    }.buttonStyle(.bordered)
                    Picker("Intelligence layer", selection: $layerIndex) {
                        ForEach(catalog.layers.indices, id: \.self) { index in
                            Label(catalog.layers[index].name, systemImage: catalog.layers[index].symbol).tag(index)
                        }
                    }.pickerStyle(.menu)
                    map(country: country, layer: layer)
                    HStack {
                        Button("Zoom out") { zoom = max(1, zoom / 1.5) }
                        Button("World") { zoom = 1 }
                        Button("Zoom in") { zoom = min(12, zoom * 1.5) }
                    }.buttonStyle(.bordered)
                    Text("Natural Earth · equal-sized scope markers identify selection, not observed values or measured intensity.").font(.caption).foregroundStyle(.secondary)
                    Divider()
                    Label(layer.name.uppercased(), systemImage: layer.symbol).font(.caption.weight(.semibold)).symbolRenderingMode(.monochrome).foregroundStyle(accent)
                    Text(layer.heading).font(.title2.weight(.semibold))
                    Text(layer.question)
                    Text("\(layer.metric): Not available").font(.headline)
                    Text("Accepted comparable observations are required before displaying a score or forecast.").foregroundStyle(.secondary)
                    ForEach(layer.drivers, id: \.self) { driver in
                        Label(driver + " · evidence required", systemImage: "circle")
                    }
                    Divider()
                    Text("PANDORA / DECISION WORKSPACE").font(.caption).foregroundStyle(accent)
                    Text("From insight to conviction.").font(.title2.weight(.semibold))
                    TextField("Working hypothesis", text: $hypothesis, axis: .vertical).textFieldStyle(.roundedBorder)
                    TextField("Next action", text: $nextAction, axis: .vertical).textFieldStyle(.roundedBorder)
                    Text("Local in-memory research notes only. Not a recommendation or saved dossier.").font(.caption).foregroundStyle(.secondary)
                }.padding()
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
        }.navigationTitle("Atlas")
    }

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
                context.fill(path, with: .color(selected && layer.kind == "choropleth" ? layer.mapColor : Color(red: 0.80, green: 0.84, blue: 0.80)), style: FillStyle(eoFill: true))
                context.stroke(path, with: .color(selected ? layer.mapColor : .white), lineWidth: selected ? 1.5 : 0.5)
            }
            let point = project(country.lon, country.lat)
            let marker = scopeMarker(kind: layer.kind, at: point)
            context.stroke(marker, with: .color(layer.mapColor), lineWidth: 2)
        }.frame(height: 280).background(Color(red: 0.91, green: 0.94, blue: 0.96)).clipShape(RoundedRectangle(cornerRadius: 12))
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
