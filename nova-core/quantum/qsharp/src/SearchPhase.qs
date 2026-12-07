namespace NovaQuantum {
    import Std.Intrinsic.*;
    import Std.Measurement.*;

    // One marked element (11) among four, one Grover iteration.
    operation GroverCheck() : Bool {
        use a = Qubit();
        use b = Qubit();
        H(a);
        H(b);
        Controlled Z([a], b);
        H(a);
        H(b);
        X(a);
        X(b);
        Controlled Z([a], b);
        X(a);
        X(b);
        H(a);
        H(b);
        let first = MResetZ(a);
        let second = MResetZ(b);
        return first == One and second == One;
    }

    // Estimate eigenphase 1/4 of S on |1>, two counting qubits.
    operation PhaseQuarterCheck() : Bool {
        use low = Qubit();
        use high = Qubit();
        use eigen = Qubit();
        X(eigen);
        H(low);
        H(high);
        Controlled S([low], eigen);
        Controlled Z([high], eigen);
        Adjoint QftTwo(low, high);
        let a = MResetZ(low);
        let b = MResetZ(high);
        Reset(eigen);
        return a == One and b == Zero;
    }
}
