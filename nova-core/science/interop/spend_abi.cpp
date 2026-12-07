// Bounded synthetic ABI reference; single-owner instance, no production authority.
using U64 = __UINT64_TYPE__;
using U32 = __UINT32_TYPE__;
static constexpr U32 capacity = 1000;
static constexpr U64 max_u64 = ~U64{0};
static U64 quantities[capacity], prices[capacity], result;
static bool initialized[capacity];
[[gnu::noinline]] static U64 quotient(U64 p) { return max_u64 / p; }
extern "C" U32 nova_reset() {
    for (U32 i = 0; i < capacity; ++i) initialized[i] = false;
    result = 0;
    return 0;
}
extern "C" U32 nova_set_line(U32 index, U64 quantity, U64 price) {
    if (index >= capacity) return 1;
    quantities[index] = quantity;
    prices[index] = price;
    initialized[index] = true;
    return 0;
}
extern "C" U32 nova_spend(U32 count) {
    result = 0;
    if (count > capacity) return 1;
    U64 total = 0;
    for (U32 i = 0; i < count; ++i) {
        if (!initialized[i]) return 1;
        const U64 q = quantities[i], p = prices[i];
        if (p != 0 && q > quotient(p)) return 2;
        const U64 subtotal = q * p;
        if (total > max_u64 - subtotal) return 2;
        total += subtotal;
    }
    result = total;
    return 0;
}
extern "C" U64 nova_result() { return result; }
