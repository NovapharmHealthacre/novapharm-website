import SwiftUI

/// NovaPharm Intelligence Regal Ultramarine; preserve system semantic surfaces.
enum NovaTheme {
    static let accent = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor(red: 168.0 / 255, green: 184.0 / 255, blue: 255.0 / 255, alpha: 1)
            : UIColor(red: 37.0 / 255, green: 70.0 / 255, blue: 216.0 / 255, alpha: 1)
    })
    // Sovereign Black on light backgrounds; system-provided readable label in dark.
    static let primaryInk = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor.label
            : UIColor(red: 11.0 / 255, green: 11.0 / 255, blue: 14.0 / 255, alpha: 1)
    })
    // Owner-approved Royal Mineral White (#FBFAEF) and Royal Porcelain White
    // (#F8F7F3) for the light appearance. Native dark materials remain dynamic.
    static let surface = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor.secondarySystemGroupedBackground
            : UIColor(red: 248.0 / 255, green: 247.0 / 255, blue: 243.0 / 255, alpha: 1)
    })
    static let background = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor.systemGroupedBackground
            : UIColor(red: 251.0 / 255, green: 250.0 / 255, blue: 239.0 / 255, alpha: 1)
    })
}

/// The full row is a tap target. A press never delays the action or moves
/// neighbouring rows. Keep the highlight even with Reduce Motion enabled.
struct NovaSelectionStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @Environment(\.accessibilityDifferentiateWithoutColor) private var differentiate
    @Environment(\.colorSchemeContrast) private var contrast
    @ScaledMetric(relativeTo: .body) private var verticalInset: CGFloat = 10

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .multilineTextAlignment(.leading)
            .foregroundStyle(NovaTheme.accent)
            .padding(.horizontal, 16)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.vertical, max(10, verticalInset))
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(NovaTheme.accent.opacity(configuration.isPressed ? 0.16 : 0.07),
                        in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay {
                if differentiate || contrast == .increased {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(NovaTheme.accent, lineWidth: configuration.isPressed ? 3 : 1)
                        .allowsHitTesting(false)
                }
            }
            .contentShape(Rectangle())
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.985 : 1)
            .animation(reduceMotion ? nil : (configuration.isPressed
                ? .easeOut(duration: 0.11)
                : .smooth(duration: 0.28)), value: configuration.isPressed)
    }
}

/// Keep selection changes local to the label. Filtering a list or editing
/// a research note must never trigger a transition of the whole screen.
private struct NovaLabelChange<Value: Equatable>: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let value: Value
    let transition: ContentTransition

    func body(content: Content) -> some View {
        content
            .contentTransition(reduceMotion ? .identity : transition)
            .animation(reduceMotion ? nil : .smooth(duration: 0.26), value: value)
    }
}

extension View {
    func novaLabelChange<Value: Equatable>(
        _ value: Value, transition: ContentTransition = .interpolate
    ) -> some View {
        modifier(NovaLabelChange(value: value, transition: transition))
    }
}
