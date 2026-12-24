namespace NovaQuantum {
    import Std.Intrinsic.*;
    import Std.Measurement.*;

    // Encode, inject one X error, coherently decode and correct.
    // Test known computational and superposition reference states.
    operation RepetitionCheck(mode : Int, error : Int) : Bool {
        if mode < 0 or mode > 3 or error < 0 or error > 2 {
            fail "Invalid bounded reference";
        }
        use data = Qubit();
        use a = Qubit();
        use b = Qubit();
        PrepareReference(mode, data);
        CNOT(data, a);
        CNOT(data, b);
        if error == 0 {
            X(data);
        } elif error == 1 {
            X(a);
        } else {
            X(b);
        }
        CNOT(data, b);
        CNOT(data, a);
        Controlled X([a, b], data);
        Adjoint PrepareReference(mode, data);
        let recovered = MResetZ(data);
        Reset(a);
        Reset(b);
        return recovered == Zero;
    }

    // Analytic variational minimum for H = 2I + X.
    operation VariationalGroundCheck() : Bool {
        use q = Qubit();
        X(q);
        H(q);
        H(q);
        return MResetZ(q) == One;
    }
}
