import { describe, expect, it } from "vitest";
import { activePromo, type Pitch } from "./pitch";

const base: Pitch = { tagline: "t", pricing: "p", pricingHighlight: "h" };
const promo = { text: "Giving it?", linkText: "Gift a copy", path: "/gift" };

describe("activePromo", () => {
    it("is null without a pitch or a promo", () => {
        expect(activePromo(null)).toBeNull();
        expect(activePromo(base)).toBeNull();
    });

    it("shows an open-ended promo", () => {
        expect(activePromo({ ...base, promo }, new Date(2030, 0, 1))).toEqual(promo);
    });

    it("shows through the whole `until` day, local time, and not after", () => {
        const p = { ...base, promo: { ...promo, until: "2026-12-25" } };
        expect(activePromo(p, new Date(2026, 11, 25, 23, 59))).not.toBeNull();
        expect(activePromo(p, new Date(2026, 11, 26, 0, 0))).toBeNull();
    });
});
