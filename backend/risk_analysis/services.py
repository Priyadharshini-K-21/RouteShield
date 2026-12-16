from datetime import datetime, timedelta, timezone
from typing import Callable, Dict, List, Optional, Tuple

# Canonical Risk Levels (ordered from lowest to highest severity)
RISK_LOW = 'LOW'
RISK_MODERATE = 'MODERATE'
RISK_HIGH = 'HIGH'
RISK_SEVERE = 'SEVERE'
RISK_NO_TRAVEL = 'NO TRAVEL'
RISK_UNAVAILABLE = 'UNAVAILABLE'

RISK_RANK = {
    RISK_UNAVAILABLE: 0,
    RISK_LOW: 1,
    RISK_MODERATE: 2,
    RISK_HIGH: 3,
    RISK_SEVERE: 4,
    RISK_NO_TRAVEL: 5,
}

TIER_WEIGHTS = {
    RISK_LOW: 0.0,
    RISK_MODERATE: 0.4,
    RISK_HIGH: 1.0,
    RISK_SEVERE: 2.0,
    RISK_NO_TRAVEL: 4.0,
    RISK_UNAVAILABLE: 0.0,
}

# Deterministic numerical base scores mapped cleanly per risk tier
TIER_BASE_SCORE = {
    RISK_UNAVAILABLE: 0.0,
    RISK_LOW: 10.0,
    RISK_MODERATE: 35.0,
    RISK_HIGH: 60.0,
    RISK_SEVERE: 82.0,
    RISK_NO_TRAVEL: 96.0,
}


def _num(val, default: Optional[float] = None) -> Optional[float]:
    if val is None:
        return default
    return float(val)


def max_risk_level(*levels: str) -> str:
    valid = [lvl for lvl in levels if lvl in RISK_RANK]
    if not valid:
        return RISK_LOW
    return max(valid, key=lambda lvl: RISK_RANK[lvl])


def classify_wind_risk(wind_mph: Optional[float]) -> str:
    """
    Wind speed thresholds (mph):
      - Below 25 mph: LOW
      - 25 to <35 mph (25-34 mph): MODERATE
      - 35 to <45 mph (35-44 mph): HIGH
      - 45 to <55 mph (45-54 mph): SEVERE
      - >= 55 mph: NO TRAVEL
    """
    if wind_mph is None:
        return RISK_LOW
    w = float(wind_mph)
    if w >= 55.0:
        return RISK_NO_TRAVEL
    if w >= 45.0:
        return RISK_SEVERE
    if w >= 35.0:
        return RISK_HIGH
    if w >= 25.0:
        return RISK_MODERATE
    return RISK_LOW


def classify_rainfall_risk(rain_in_per_hr: Optional[float]) -> str:
    """
    Rainfall intensity thresholds (inches/hour).
    Boundary convention for stated overlapping endpoints:
      - Below 0.10: LOW (< 0.10)
      - 0.10-0.25: MODERATE (0.10 <= r < 0.25)
      - 0.25-0.50: HIGH (0.25 <= r < 0.50)
      - 0.50-1.00: SEVERE (0.50 <= r <= 1.00)
      - Above 1.00: NO TRAVEL (> 1.00)
    """
    if rain_in_per_hr is None:
        return RISK_LOW
    r = float(rain_in_per_hr)
    if r > 1.00:
        return RISK_NO_TRAVEL
    if r >= 0.50:
        return RISK_SEVERE
    if r >= 0.25:
        return RISK_HIGH
    if r >= 0.10:
        return RISK_MODERATE
    return RISK_LOW


def classify_snowfall_risk(snow_in_per_hr: Optional[float]) -> str:
    """
    Snowfall intensity thresholds (inches/hour).
    Boundary convention for stated overlapping endpoints:
      - Below 0.5: LOW (< 0.5)
      - 0.5-1.0: MODERATE (0.5 <= s < 1.0)
      - 1.0-2.0: HIGH (1.0 <= s < 2.0)
      - 2.0-3.0: SEVERE (2.0 <= s <= 3.0)
      - Above 3.0: NO TRAVEL (> 3.0)
    """
    if snow_in_per_hr is None:
        return RISK_LOW
    s = float(snow_in_per_hr)
    if s > 3.0:
        return RISK_NO_TRAVEL
    if s >= 2.0:
        return RISK_SEVERE
    if s >= 1.0:
        return RISK_HIGH
    if s >= 0.5:
        return RISK_MODERATE
    return RISK_LOW


def evaluate_load_weight_rules(
    wind_mph: Optional[float], load_weight: int
) -> Tuple[Optional[str], List[str]]:
    """
    Exact load-weight rules:
      1. Wind speed >= 55 mph -> NO TRAVEL for any load.
      2. Wind speed 45-54 mph (45 <= wind < 55) with load weight > 30,000 lb -> NO TRAVEL.
      3. Wind speed 35-44 mph (35 <= wind < 45) with load weight > 40,000 lb -> SEVERE.
    """
    if wind_mph is None:
        return None, []
    w = float(wind_mph)
    weight = int(load_weight)

    if w >= 55.0:
        return RISK_NO_TRAVEL, [f'Wind {w:.1f} mph (>=55 mph): NO TRAVEL for any load']
    if 45.0 <= w < 55.0 and weight > 30000:
        return RISK_NO_TRAVEL, [
            f'Wind {w:.1f} mph (45-54 mph) with load {weight:,} lb (>30,000 lb): NO TRAVEL'
        ]
    if 35.0 <= w < 45.0 and weight > 40000:
        return RISK_SEVERE, [
            f'Wind {w:.1f} mph (35-44 mph) with load {weight:,} lb (>40,000 lb): escalated to SEVERE'
        ]
    return None, []


def classify_load_weight(load_weight: int) -> Tuple[str, int, bool]:
    """Descriptive weight bracket used for UI advisory metadata."""
    weight = int(load_weight)
    gvw = 35000 + weight
    is_overweight = gvw > 80000
    if weight <= 10000:
        return 'Empty / Very Light', gvw, is_overweight
    if weight <= 30000:
        return 'Light-Medium (<=30k lb)', gvw, is_overweight
    if weight <= 40000:
        return 'Standard Heavy (30k-40k lb)', gvw, is_overweight
    return 'Max Heavy (>40k lb)', gvw, is_overweight


def _compute_deterministic_score(
    overall_tier: str,
    wind_mph: Optional[float],
    rain_in: Optional[float],
    snow_in: Optional[float],
) -> float:
    """
    Deterministic numerical risk score (0-100) anchored cleanly inside each tier band:
      - UNAVAILABLE: 0.0
      - LOW: 0-24
      - MODERATE: 25-49
      - HIGH: 50-74
      - SEVERE: 75-89
      - NO TRAVEL: 90-100
    """
    if overall_tier == RISK_UNAVAILABLE:
        return 0.0

    w = _num(wind_mph, 0.0) or 0.0
    r = _num(rain_in, 0.0) or 0.0
    s = _num(snow_in, 0.0) or 0.0

    if overall_tier == RISK_LOW:
        sub = max(w / 25.0, r / 0.10, s / 0.5)
        return round(min(24.0, max(2.0, sub * 22.0)), 1)
    if overall_tier == RISK_MODERATE:
        sub = max(
            (w - 25.0) / 10.0 if w >= 25.0 else 0.0,
            (r - 0.10) / 0.15 if r >= 0.10 else 0.0,
            (s - 0.5) / 0.5 if s >= 0.5 else 0.0,
        )
        return round(min(49.0, 25.0 + max(0.0, min(1.0, sub)) * 24.0), 1)
    if overall_tier == RISK_HIGH:
        sub = max(
            (w - 35.0) / 10.0 if w >= 35.0 else 0.0,
            (r - 0.25) / 0.25 if r >= 0.25 else 0.0,
            (s - 1.0) / 1.0 if s >= 1.0 else 0.0,
        )
        return round(min(74.0, 50.0 + max(0.0, min(1.0, sub)) * 24.0), 1)
    if overall_tier == RISK_SEVERE:
        sub = max(
            (w - 45.0) / 10.0 if w >= 45.0 else 0.0,
            (r - 0.50) / 0.50 if r >= 0.50 else 0.0,
            (s - 2.0) / 1.0 if s >= 2.0 else 0.0,
        )
        return round(min(89.0, 75.0 + max(0.0, min(1.0, sub)) * 14.0), 1)
    # RISK_NO_TRAVEL
    excess = max(
        (w - 55.0) / 20.0 if w >= 55.0 else 0.3,
        (r - 1.0) / 1.0 if r > 1.0 else 0.0,
        (s - 3.0) / 2.0 if s > 3.0 else 0.0,
    )
    return round(min(100.0, 90.0 + max(0.0, min(1.0, excess)) * 10.0), 1)


def classify_base_weather_risk(weather: dict) -> Tuple[str, float]:
    """
    Classifies base meteorological risk (highest of wind, rainfall, snowfall)
    without load-weight rules. Used by point forecast endpoint and checkpoint analysis.
    """
    if weather.get('forecast_available') is False:
        return RISK_UNAVAILABLE, 0.0

    wind = _num(weather.get('wind_mph'))
    rain = _num(weather.get('rain_in_per_hr'), _num(weather.get('precip_in')))
    snow = _num(weather.get('snow_in_per_hr'), _num(weather.get('snow_in')))

    wind_risk = classify_wind_risk(wind)
    rain_risk = classify_rainfall_risk(rain)
    snow_risk = classify_snowfall_risk(snow)

    overall = max_risk_level(wind_risk, rain_risk, snow_risk)
    score = _compute_deterministic_score(overall, wind, rain, snow)
    return overall, score


def evaluate_checkpoint_risk(weather: dict, load_weight: int) -> dict:
    """
    Full checkpoint risk classification pipeline:
      1. Classify wind risk
      2. Classify rainfall risk
      3. Classify snowfall risk
      4. Apply load-weight rules
      5. Overall risk = highest applicable risk level
      6. Return individual weather risks, applied rules, and final overall risk & score
    """
    if weather.get('forecast_available') is False:
        return {
            'wind_risk': RISK_UNAVAILABLE,
            'rainfall_risk': RISK_UNAVAILABLE,
            'snowfall_risk': RISK_UNAVAILABLE,
            'load_weight_rule_risk': None,
            'base_risk_tier': RISK_UNAVAILABLE,
            'final_risk_tier': RISK_UNAVAILABLE,
            'risk_score': 0.0,
            'applied_weight_rules': ['Forecast unavailable for this arrival window'],
        }

    wind = _num(weather.get('wind_mph'))
    rain = _num(weather.get('rain_in_per_hr'), _num(weather.get('precip_in')))
    snow = _num(weather.get('snow_in_per_hr'), _num(weather.get('snow_in')))

    wind_risk = classify_wind_risk(wind)
    rain_risk = classify_rainfall_risk(rain)
    snow_risk = classify_snowfall_risk(snow)
    base_tier = max_risk_level(wind_risk, rain_risk, snow_risk)

    weight_rule_risk, applied_rules = evaluate_load_weight_rules(wind, load_weight)
    final_tier = (
        max_risk_level(base_tier, weight_rule_risk)
        if weight_rule_risk is not None
        else base_tier
    )
    risk_score = _compute_deterministic_score(final_tier, wind, rain, snow)

    return {
        'wind_risk': wind_risk,
        'rainfall_risk': rain_risk,
        'snowfall_risk': snow_risk,
        'load_weight_rule_risk': weight_rule_risk,
        'base_risk_tier': base_tier,
        'final_risk_tier': final_tier,
        'risk_score': risk_score,
        'applied_weight_rules': applied_rules,
    }


def build_48h_slider_series(
    hourly_records: List[dict],
    departure_datetime: datetime,
    load_weight: int,
    match_weather_fn: Callable[[List[dict], datetime], dict],
) -> List[dict]:
    dep_utc = (
        departure_datetime.replace(tzinfo=timezone.utc)
        if departure_datetime.tzinfo is None
        else departure_datetime.astimezone(timezone.utc)
    )
    series: List[dict] = []
    for hour_offset in range(0, 49):
        slot_dt = dep_utc + timedelta(hours=hour_offset)
        weather = match_weather_fn(hourly_records, slot_dt)
        eval_res = evaluate_checkpoint_risk(weather, load_weight)
        series.append({
            'hour_offset': hour_offset,
            'timestamp': slot_dt.isoformat().replace('+00:00', 'Z'),
            'forecast_available': weather.get('forecast_available', False),
            'risk_score': eval_res['risk_score'],
            'tier': eval_res['final_risk_tier'],
            'individual_risks': {
                'wind_risk': eval_res['wind_risk'],
                'rainfall_risk': eval_res['rainfall_risk'],
                'snowfall_risk': eval_res['snowfall_risk'],
                'load_weight_rule_risk': eval_res['load_weight_rule_risk'],
                'overall_risk': eval_res['final_risk_tier'],
            },
            'applied_weight_rules': eval_res['applied_weight_rules'],
            'weather': weather,
        })
    return series


def aggregate_route_risk_miles(
    checkpoints_data: List[dict], total_distance_miles: Optional[float] = None
) -> Dict[str, object]:
    """
    Aggregates route segment miles across LOW, MODERATE, HIGH, SEVERE, NO TRAVEL, UNAVAILABLE,
    calculates distance-weighted average numerical risk score and percentages per category.
    """
    breakdown = {
        'low': 0.0,
        'moderate': 0.0,
        'high': 0.0,
        'severe': 0.0,
        'no_travel': 0.0,
        'unavailable': 0.0,
    }
    tier_to_key = {
        RISK_LOW: 'low',
        RISK_MODERATE: 'moderate',
        RISK_HIGH: 'high',
        RISK_SEVERE: 'severe',
        RISK_NO_TRAVEL: 'no_travel',
        RISK_UNAVAILABLE: 'unavailable',
    }

    weighted_risk_miles = 0.0
    score_miles_sum = 0.0
    total_seg_miles = 0.0

    for cp in checkpoints_data:
        seg_miles = float(cp.get('segment_miles', 0.0))
        tier = str(cp.get('final_risk_tier', RISK_LOW)).upper()
        key = tier_to_key.get(tier, 'low')
        breakdown[key] = round(breakdown[key] + seg_miles, 2)
        weighted_risk_miles += seg_miles * TIER_WEIGHTS.get(tier, 0.0)
        score_miles_sum += seg_miles * float(cp.get('risk_score', 0.0))
        total_seg_miles += seg_miles

    denom = total_distance_miles if (total_distance_miles and total_distance_miles > 0) else total_seg_miles
    if denom > 0:
        percentages = {
            k: round((v / denom) * 100.0, 1)
            for k, v in breakdown.items()
        }
        avg_score = round(score_miles_sum / (total_seg_miles if total_seg_miles > 0 else denom), 1)
    else:
        percentages = {k: 0.0 for k in breakdown}
        avg_score = 0.0

    exposed = round(
        breakdown['moderate'] + breakdown['high'] + breakdown['severe'] + breakdown['no_travel'],
        1,
    )
    rounded_breakdown = {k: round(v, 1) for k, v in breakdown.items()}

    return {
        'risk_breakdown_miles': rounded_breakdown,
        'risk_percentages': percentages,
        'weighted_risk_miles': round(weighted_risk_miles, 1),
        'exposed_risk_miles': exposed,
        'average_risk_score': avg_score,
    }


def _lexicographic_safe_key(route: dict) -> Tuple[float, float, float, float, int]:
    bd = route['risk_breakdown_miles']
    return (
        float(bd.get('severe', 0.0)),
        float(bd.get('high', 0.0)),
        float(route.get('average_risk_score', 0.0)),
        float(route.get('total_duration_minutes', 0.0)),
        int(route.get('route_index', 0)),
    )


def _describe_deciding_criterion(best: dict, other: dict) -> Tuple[str, str]:
    b_bd = best['risk_breakdown_miles']
    o_bd = other['risk_breakdown_miles']

    b_nt = float(b_bd.get('no_travel', 0.0))
    o_nt = float(o_bd.get('no_travel', 0.0))
    if o_nt > 0 and b_nt == 0:
        return (
            'Safety Eligibility (NO TRAVEL)',
            f"Excluded as unsafe due to {o_nt:.1f} NO TRAVEL miles.",
        )

    b_sev, o_sev = float(b_bd.get('severe', 0.0)), float(o_bd.get('severe', 0.0))
    if b_sev != o_sev:
        return (
            'Fewest Severe Miles',
            f"{b_sev:.1f} mi Severe vs. {o_sev:.1f} mi on {other['name']}.",
        )

    b_high, o_high = float(b_bd.get('high', 0.0)), float(o_bd.get('high', 0.0))
    if b_high != o_high:
        return (
            'Fewest High-Risk Miles',
            f"Tied on Severe ({b_sev:.1f} mi); {b_high:.1f} mi High vs. {o_high:.1f} mi on {other['name']}.",
        )

    b_avg = float(best.get('average_risk_score', 0.0))
    o_avg = float(other.get('average_risk_score', 0.0))
    if b_avg != o_avg:
        return (
            'Lowest Average Risk Score',
            f"Tied on Severe ({b_sev:.1f} mi) & High ({b_high:.1f} mi); avg risk {b_avg:.1f} vs. {o_avg:.1f}.",
        )

    b_dur = float(best.get('total_duration_minutes', 0.0))
    o_dur = float(other.get('total_duration_minutes', 0.0))
    if b_dur != o_dur:
        return (
            'Shortest Travel Time',
            f"Tied on Severe, High, and avg risk ({b_avg:.1f}); faster by {round(o_dur - b_dur)} min.",
        )

    return ('Tie-Breaker (Route Order)', 'Identical safety and travel-time metrics across all priority criteria.')


def recommend_safest_route(routes_data: List[dict]) -> Tuple[Optional[int], str, dict]:
    """
    Lexicographic route recommendation strictly ordered by:
      1. Fewest Severe miles
      2. Fewest High miles
      3. Lowest average risk score
      4. Shortest travel time

    Safety rule: Routes with NO TRAVEL miles (> 0) are marked unsafe and ineligible
    for safe recommendation. If all routes contain NO TRAVEL miles, no route is
    recommended as safe (recommended_route_index = None, status = 'NO_SAFE_ROUTE').
    """
    if not routes_data:
        details = {
            'recommended_route_id': None,
            'route_name': None,
            'recommendation_status': 'NO_ROUTES_AVAILABLE',
            'severe_miles': 0.0,
            'high_risk_miles': 0.0,
            'average_risk_score': 0.0,
            'travel_time_minutes': 0.0,
            'explanation': 'No routes available to evaluate.',
            'comparisons': [],
        }
        return None, 'No routes available to evaluate.', details

    for r in routes_data:
        r['is_recommended'] = False
        bd = r['risk_breakdown_miles']
        r['is_unsafe_no_travel'] = float(bd.get('no_travel', 0.0)) > 0.0

    safe_routes = [r for r in routes_data if not r['is_unsafe_no_travel']]

    if not safe_routes:
        # Rank unsafe routes transparently only to build comparison context; NONE is safe/recommended
        ranked_unsafe = sorted(
            routes_data,
            key=lambda r: (
                float(r['risk_breakdown_miles'].get('no_travel', 0.0)),
                *_lexicographic_safe_key(r),
            ),
        )
        for rank_pos, r in enumerate(ranked_unsafe):
            r['composite_score'] = round(90.0 + rank_pos * 1.0, 1)

        summary = (
            f"NO SAFE ROUTE AVAILABLE: All {len(routes_data)} route options encounter "
            f"NO TRAVEL weather conditions. Do not dispatch until conditions improve."
        )
        comparisons = [
            {
                'route_index': r['route_index'],
                'name': r['name'],
                'is_unsafe_no_travel': True,
                'no_travel_miles': float(r['risk_breakdown_miles'].get('no_travel', 0.0)),
                'severe_miles': float(r['risk_breakdown_miles'].get('severe', 0.0)),
                'high_risk_miles': float(r['risk_breakdown_miles'].get('high', 0.0)),
                'average_risk_score': float(r.get('average_risk_score', 0.0)),
                'travel_time_minutes': float(r.get('total_duration_minutes', 0.0)),
                'deciding_criterion': 'Unsafe (NO TRAVEL)',
                'comparison_summary': (
                    f"Ineligible: {float(r['risk_breakdown_miles'].get('no_travel', 0.0)):.1f} mi NO TRAVEL, "
                    f"{float(r['risk_breakdown_miles'].get('severe', 0.0)):.1f} mi Severe, "
                    f"{float(r['risk_breakdown_miles'].get('high', 0.0)):.1f} mi High."
                ),
            }
            for r in ranked_unsafe
        ]
        details = {
            'recommended_route_id': None,
            'route_name': None,
            'recommendation_status': 'NO_SAFE_ROUTE',
            'severe_miles': None,
            'high_risk_miles': None,
            'average_risk_score': None,
            'travel_time_minutes': None,
            'explanation': summary,
            'comparisons': comparisons,
        }
        return None, summary, details

    ranked_safe = sorted(safe_routes, key=_lexicographic_safe_key)
    best = ranked_safe[0]
    best['is_recommended'] = True

    # Assign deterministic lexicographic rank score (1 = best) for display
    ordered_all = ranked_safe + sorted(
        [r for r in routes_data if r['is_unsafe_no_travel']],
        key=lambda r: (
            float(r['risk_breakdown_miles'].get('no_travel', 0.0)),
            *_lexicographic_safe_key(r),
        ),
    )
    for rank_pos, r in enumerate(ordered_all):
        r['composite_score'] = round(
            float(r.get('average_risk_score', 0.0)) + (100.0 if r['is_unsafe_no_travel'] else 0.0),
            1,
        )

    best_bd = best['risk_breakdown_miles']
    best_sev = float(best_bd.get('severe', 0.0))
    best_high = float(best_bd.get('high', 0.0))
    best_avg = float(best.get('average_risk_score', 0.0))
    best_dur = float(best.get('total_duration_minutes', 0.0))

    others = [r for r in ordered_all if r['route_index'] != best['route_index']]
    comparisons = []
    reason_clauses = []
    for other in others:
        o_bd = other['risk_breakdown_miles']
        criterion, desc = _describe_deciding_criterion(best, other)
        reason_clauses.append(f"vs. {other['name']}: {desc}")
        comparisons.append({
            'route_index': other['route_index'],
            'name': other['name'],
            'is_unsafe_no_travel': other['is_unsafe_no_travel'],
            'no_travel_miles': float(o_bd.get('no_travel', 0.0)),
            'severe_miles': float(o_bd.get('severe', 0.0)),
            'high_risk_miles': float(o_bd.get('high', 0.0)),
            'average_risk_score': float(other.get('average_risk_score', 0.0)),
            'travel_time_minutes': float(other.get('total_duration_minutes', 0.0)),
            'severe_miles_diff': round(float(o_bd.get('severe', 0.0)) - best_sev, 1),
            'high_miles_diff': round(float(o_bd.get('high', 0.0)) - best_high, 1),
            'average_risk_diff': round(float(other.get('average_risk_score', 0.0)) - best_avg, 1),
            'travel_time_diff_minutes': round(float(other.get('total_duration_minutes', 0.0)) - best_dur, 1),
            'deciding_criterion': criterion,
            'comparison_summary': desc,
        })

    if comparisons:
        primary_reason = comparisons[0]['deciding_criterion']
        summary = (
            f"{best['name']} recommended ({primary_reason}): "
            f"{best_sev:.1f} mi Severe, {best_high:.1f} mi High, "
            f"avg risk {best_avg:.1f}, {round(best_dur)} min. "
            + ' '.join(reason_clauses)
        )
    else:
        summary = (
            f"{best['name']} is the only evaluated route and is safe to travel "
            f"({best_sev:.1f} mi Severe, {best_high:.1f} mi High, avg risk {best_avg:.1f})."
        )

    details = {
        'recommended_route_id': best.get('route_index'),
        'route_name': best['name'],
        'recommendation_status': 'RECOMMENDED_SAFE',
        'severe_miles': best_sev,
        'high_risk_miles': best_high,
        'average_risk_score': best_avg,
        'travel_time_minutes': best_dur,
        'explanation': summary,
        'comparisons': comparisons,
    }
    return best['route_index'], summary, details
