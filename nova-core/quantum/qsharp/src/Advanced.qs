namespace NovaQuantum {
    import Std.Intrinsic.*;
    import Std.Measurement.*;

    operation PrepareReference(mode : Int, q : Qubit) : Unit is Adj {
        if mode == 1 {
            X(q);
        } elif mode == 2 {
            H(q);
        } elif mode == 3 {
            H(q);
            S(q);
        }
    }

    // Check fidelity to a known state after teleportation, in its own basis.
    operation TeleportCheck(mode : Int) : Bool {
        if mode < 0 or mode > 3 {
            fail "Unsupported reference state";
        }
        use message = Qubit();
        use sender = Qubit();
        use receiver = Qubit();
        PrepareReference(mode, message);
        H(sender);
        CNOT(sender, receiver);
        CNOT(message, sender);
        H(message);
        let phase = MResetZ(message);
        let bit = MResetZ(sender);
        if bit == One {
            X(receiver);
        }
        if phase == One {
            Z(receiver);
        }
        Adjoint PrepareReference(mode, receiver);
        return MResetZ(receiver) == Zero;
    }

    // Positive-exponent two-qubit QFT, low qubit is the least significant bit.
    operation QftTwo(low : Qubit, high : Qubit) : Unit is Adj {
        H(high);
        Controlled S([high], low);
        H(low);
        SWAP(low, high);
    }

    // Fourier transform of |01> is |+i> on low and |-> on high.
    operation QftPhaseCheck() : Bool {
        use low = Qubit();
        use high = Qubit();
        X(low);
        QftTwo(low, high);
        Adjoint S(low);
        H(low);
        Z(high);
        H(high);
        let a = MResetZ(low);
        let b = MResetZ(high);
        return a == Zero and b == Zero;
    }

    operation QftRoundTrip() : Bool {
        use low = Qubit();
        use high = Qubit();
        H(low);
        S(low);
        X(high);
        QftTwo(low, high);
        Adjoint QftTwo(low, high);
        Adjoint S(low);
        H(low);
        X(high);
        let a = MResetZ(low);
        let b = MResetZ(high);
        return a == Zero and b == Zero;
    }
}
