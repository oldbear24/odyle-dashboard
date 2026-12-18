package odyle

import (
	"math"
	"testing"
)

// spiritmasters are a class as PLAYNC listed it on 18 Dec 2026: 400 characters from item level
// 1,500 to 3,800 whose combat power grows a little faster than their item level (64 per item
// level at 1,671, 80 at 3,800), up to 20 % either side of it, and the four at the top of the list
// whose combat power their gear does not give.
func spiritmasters() (legitimate, odd []powerLevel) {
	for n := range 400 {
		level := 1500 + float64(n)*2300/399
		usual := 64 * level * math.Pow(level/1671, 0.27)
		spread := 1 + 0.2*math.Sin(float64(n)*1.7) // deterministic, -20 % to +20 %
		legitimate = append(legitimate, powerLevel{int64(usual * spread), int64(level)})
	}
	odd = []powerLevel{{405617, 1734}, {405617, 2768}, {405617, 2728}, {393117, 1566}}
	return legitimate, odd
}

// The curve leaves out the characters whose combat power their item level does not give, and
// none of the others, the strongest included.
func TestThePowerCurveTellsTheOddOnes(t *testing.T) {
	legitimate, odd := spiritmasters()
	curve := newPowerCurve(append(append([]powerLevel{}, legitimate...), odd...))
	if curve == nil || len(curve.points) != 16 {
		t.Fatalf("curve %+v", curve)
	}
	for i := 1; i < len(curve.points); i++ {
		if a, b := curve.points[i-1], curve.points[i]; b.level <= a.level || b.power < a.power {
			t.Fatalf("points %v", curve.points)
		}
	}
	for _, p := range odd {
		if !curve.odd(p) {
			t.Fatalf("%+v is not odd: usual %.0f", p, curve.usual(float64(p.ItemLevel)))
		}
	}
	for _, p := range legitimate {
		if curve.odd(p) {
			t.Fatalf("%+v is odd: usual %.0f", p, curve.usual(float64(p.ItemLevel)))
		}
	}
	// What it gives follows the class, past its ends too.
	for _, level := range []float64{1000, 1671, 2700, 3800, 4500} {
		want := 64 * level * math.Pow(level/1671, 0.27)
		if got := curve.usual(level); math.Abs(got/want-1) > 0.1 {
			t.Fatalf("at item level %.0f: %.0f, not about %.0f", level, got, want)
		}
	}
	// Characters at the item level of the strongest with twice their usual are odd; those
	// without an item level or combat power are not.
	if !curve.odd(powerLevel{2 * 304006, 3766}) || curve.odd(powerLevel{405617, 0}) || curve.odd(powerLevel{0, 1734}) {
		t.Fatal("odd")
	}
}

// A class with fewer than curveLeast characters with an item level has no curve, and none of it is
// odd; one at a single item level has a point.
func TestThePowerCurveNeedsCharacters(t *testing.T) {
	legitimate, odd := spiritmasters()
	few := append(append([]powerLevel{}, legitimate[:curveLeast-2]...), odd[0], powerLevel{500000, 0})
	if curve := newPowerCurve(few); curve != nil || curve.odd(odd[0]) {
		t.Fatalf("curve %+v", curve)
	}
	same := []powerLevel{}
	for n := range curveLeast * 3 {
		same = append(same, powerLevel{200000 + int64(n), 2500})
	}
	if curve := newPowerCurve(same); curve == nil || len(curve.points) != 1 || !curve.odd(powerLevel{405617, 2500}) || curve.odd(powerLevel{200000, 2500}) {
		t.Fatalf("curve %+v", curve)
	}
}

// The armory works a class's curve out once and keeps it; a class without one is not kept.
func TestPowerCurvesAreKept(t *testing.T) {
	app := newTestApp(t)
	for n := 1; n <= curveLeast; n++ {
		rankOf(t, app, n, "Chanter", int64(n)*10000, false, nil)
	}
	curves := stateOf(app).curves
	curve, err := curves.of(app, "Chanter")
	if err != nil || curve == nil {
		t.Fatalf("curve %+v %v", curve, err)
	}
	if again, _ := curves.of(app, "Chanter"); again != curve {
		t.Fatal("worked out again")
	}
	if none, err := curves.of(app, "Cleric"); none != nil || err != nil || len(curves.kept) != 1 {
		t.Fatalf("Cleric %+v %v, %d kept", none, err, len(curves.kept))
	}
}
