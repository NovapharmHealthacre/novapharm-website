namespace NovaQuantum {
    import Std.Intrinsic.*;
    import Std.Measurement.*;

    operation BitFlip() : Bool {
        use q = Qubit();
        X(q);
        return MResetZ(q) == One;
    }

    operation HadamardRoundTrip() : Bool {
        use q = Qubit();
        H(q);
        H(q);
        return MResetZ(q) == One;
    }

    operation BellZ() : (Bool, Bool) {
        use a = Qubit();
        use b = Qubit();
        H(a);
        CNOT(a, b);
        return (MResetZ(a) == One, MResetZ(b) == One);
    }

    operation BellX() : (Bool, Bool) {
        use a = Qubit();
        use b = Qubit();
        H(a);
        CNOT(a, b);
        H(a);
        H(b);
        return (MResetZ(a) == One, MResetZ(b) == One);
    }
}
