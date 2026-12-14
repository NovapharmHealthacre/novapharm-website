namespace NovaScience

def dot2 (a b c d : Nat) : Nat := a * c + b * d

theorem dot2_symmetric (a b c d : Nat) :
    dot2 a b c d = dot2 c d a b := by
  unfold dot2
  rw [Nat.mul_comm a c, Nat.mul_comm b d]

theorem dot2_zero_right (a b : Nat) : dot2 a b 0 0 = 0 := by
  simp [dot2]

example : dot2 1 2 3 4 = 11 := rfl

end NovaScience
