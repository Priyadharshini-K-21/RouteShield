from django.test import TestCase
from risk_analysis.services import (
    RISK_HIGH,
    RISK_LOW,
    RISK_MODERATE,
    RISK_NO_TRAVEL,
    RISK_SEVERE,
    RISK_UNAVAILABLE,
    aggregate_route_risk_miles,
    classify_rainfall_risk,
    classify_snowfall_risk,
    classify_wind_risk,
    evaluate_checkpoint_risk,
    evaluate_load_weight_rules,
    recommend_safest_route,
)


class WindThresholdTests(TestCase):
    def test_wind_thresholds_and_boundaries(self):
        self.assertEqual(classify_wind_risk(0.0), RISK_LOW)
        self.assertEqual(classify_wind_risk(24.9), RISK_LOW)
        self.assertEqual(classify_wind_risk(25.0), RISK_MODERATE)
        self.assertEqual(classify_wind_risk(34.9), RISK_MODERATE)
        self.assertEqual(classify_wind_risk(35.0), RISK_HIGH)
        self.assertEqual(classify_wind_risk(44.9), RISK_HIGH)
        self.assertEqual(classify_wind_risk(45.0), RISK_SEVERE)
        self.assertEqual(classify_wind_risk(54.0), RISK_SEVERE)
        self.assertEqual(classify_wind_risk(54.9), RISK_SEVERE)
        self.assertEqual(classify_wind_risk(55.0), RISK_NO_TRAVEL)
        self.assertEqual(classify_wind_risk(75.0), RISK_NO_TRAVEL)


class RainfallThresholdTests(TestCase):
    def test_rainfall_thresholds_and_boundary_convention(self):
        # Convention: lower-inclusive, upper-exclusive for intermediate bands; <= 1.00 for SEVERE, > 1.00 for NO TRAVEL
        self.assertEqual(classify_rainfall_risk(0.0), RISK_LOW)
        self.assertEqual(classify_rainfall_risk(0.09), RISK_LOW)
        self.assertEqual(classify_rainfall_risk(0.10), RISK_MODERATE)
        self.assertEqual(classify_rainfall_risk(0.249), RISK_MODERATE)
        self.assertEqual(classify_rainfall_risk(0.25), RISK_HIGH)
        self.assertEqual(classify_rainfall_risk(0.499), RISK_HIGH)
        self.assertEqual(classify_rainfall_risk(0.50), RISK_SEVERE)
        self.assertEqual(classify_rainfall_risk(1.00), RISK_SEVERE)
        self.assertEqual(classify_rainfall_risk(1.01), RISK_NO_TRAVEL)


class SnowfallThresholdTests(TestCase):
    def test_snowfall_thresholds_and_boundary_convention(self):
        # Convention: lower-inclusive, upper-exclusive for intermediate bands; <= 3.0 for SEVERE, > 3.0 for NO TRAVEL
        self.assertEqual(classify_snowfall_risk(0.0), RISK_LOW)
        self.assertEqual(classify_snowfall_risk(0.49), RISK_LOW)
        self.assertEqual(classify_snowfall_risk(0.5), RISK_MODERATE)
        self.assertEqual(classify_snowfall_risk(0.99), RISK_MODERATE)
        self.assertEqual(classify_snowfall_risk(1.0), RISK_HIGH)
        self.assertEqual(classify_snowfall_risk(1.99), RISK_HIGH)
        self.assertEqual(classify_snowfall_risk(2.0), RISK_SEVERE)
        self.assertEqual(classify_snowfall_risk(3.0), RISK_SEVERE)
        self.assertEqual(classify_snowfall_risk(3.01), RISK_NO_TRAVEL)


class LoadWeightRuleTests(TestCase):
    def test_rule_1_wind_55_plus_is_no_travel_for_any_load(self):
        for weight in (0, 15000, 35000, 45000):
            tier, rules = evaluate_load_weight_rules(55.0, weight)
            self.assertEqual(tier, RISK_NO_TRAVEL)
            self.assertTrue(rules)

    def test_rule_2_wind_45_to_54_and_weight_over_30000_is_no_travel(self):
        # Critical case 4: Wind 45 mph with load 30,000 lb stays SEVERE (Rule 2 is strictly > 30,000)
        tier_at_boundary, _ = evaluate_load_weight_rules(45.0, 30000)
        self.assertIsNone(tier_at_boundary)
        res_boundary = evaluate_checkpoint_risk(
            {'wind_mph': 45.0, 'rain_in_per_hr': 0.0, 'snow_in_per_hr': 0.0},
            load_weight=30000,
        )
        self.assertEqual(res_boundary['final_risk_tier'], RISK_SEVERE)

        # Critical case 5: Wind 45 mph with load > 30,000 lb -> NO TRAVEL
        tier_over, rules = evaluate_load_weight_rules(45.0, 30001)
        self.assertEqual(tier_over, RISK_NO_TRAVEL)
        self.assertTrue(any('30,000' in r for r in rules))

        tier_upper_wind, _ = evaluate_load_weight_rules(54.0, 35000)
        self.assertEqual(tier_upper_wind, RISK_NO_TRAVEL)

    def test_rule_3_wind_35_to_44_and_weight_over_40000_is_severe(self):
        # Exactly 40,000 lb does NOT trigger Rule 3 (> 40,000 strict)
        tier_at_boundary, _ = evaluate_load_weight_rules(40.0, 40000)
        self.assertIsNone(tier_at_boundary)

        # 40,001 lb escalates HIGH wind (35-44 mph) to SEVERE
        tier_over, rules = evaluate_load_weight_rules(35.0, 40001)
        self.assertEqual(tier_over, RISK_SEVERE)
        self.assertTrue(any('40,000' in r for r in rules))

        res = evaluate_checkpoint_risk(
            {'wind_mph': 38.0, 'rain_in_per_hr': 0.0, 'snow_in_per_hr': 0.0},
            load_weight=42000,
        )
        self.assertEqual(res['wind_risk'], RISK_HIGH)
        self.assertEqual(res['base_risk_tier'], RISK_HIGH)
        self.assertEqual(res['load_weight_rule_risk'], RISK_SEVERE)
        self.assertEqual(res['final_risk_tier'], RISK_SEVERE)


class CheckpointAndRouteSummaryTests(TestCase):
    def test_checkpoint_picks_highest_applicable_risk(self):
        # LOW wind, LOW rain, HIGH snow -> overall HIGH
        res = evaluate_checkpoint_risk(
            {'wind_mph': 12.0, 'rain_in_per_hr': 0.05, 'snow_in_per_hr': 1.5},
            load_weight=25000,
        )
        self.assertEqual(res['wind_risk'], RISK_LOW)
        self.assertEqual(res['rainfall_risk'], RISK_LOW)
        self.assertEqual(res['snowfall_risk'], RISK_HIGH)
        self.assertEqual(res['final_risk_tier'], RISK_HIGH)

    def test_route_summary_segment_mileage_percentages_and_average_score(self):
        checkpoints = [
            {'segment_miles': 50.0, 'final_risk_tier': RISK_LOW, 'risk_score': 10.0},
            {'segment_miles': 25.0, 'final_risk_tier': RISK_MODERATE, 'risk_score': 35.0},
            {'segment_miles': 15.0, 'final_risk_tier': RISK_HIGH, 'risk_score': 60.0},
            {'segment_miles': 10.0, 'final_risk_tier': RISK_NO_TRAVEL, 'risk_score': 96.0},
        ]
        summary = aggregate_route_risk_miles(checkpoints, total_distance_miles=100.0)
        self.assertEqual(
            summary['risk_breakdown_miles'],
            {'low': 50.0, 'moderate': 25.0, 'high': 15.0, 'severe': 0.0, 'no_travel': 10.0, 'unavailable': 0.0},
        )
        self.assertEqual(
            summary['risk_percentages'],
            {'low': 50.0, 'moderate': 25.0, 'high': 15.0, 'severe': 0.0, 'no_travel': 10.0, 'unavailable': 0.0},
        )
        # Distance-weighted avg = (50*10 + 25*35 + 15*60 + 10*96) / 100 = 3235/100 = 32.4
        self.assertEqual(summary['average_risk_score'], 32.4)
        # Weighted risk miles = 50*0 + 25*0.4 + 15*1.0 + 10*4.0 = 65.0
        self.assertEqual(summary['weighted_risk_miles'], 65.0)
        self.assertEqual(summary['exposed_risk_miles'], 50.0)

    def test_unavailable_forecast_not_fabricated(self):
        res = evaluate_checkpoint_risk(
            {'forecast_available': False, 'wind_mph': None}, load_weight=42000
        )
        self.assertEqual(res['final_risk_tier'], RISK_UNAVAILABLE)
        self.assertEqual(res['risk_score'], 0.0)

    def test_no_travel_route_is_excluded_even_if_faster_with_zero_severe(self):
        routes = [
            {
                'route_index': 0,
                'name': 'Route 1 (NO TRAVEL segment)',
                'total_duration_minutes': 180.0,
                'weighted_risk_miles': 40.0,
                'average_risk_score': 15.0,
                'risk_breakdown_miles': {
                    'low': 90, 'moderate': 0, 'high': 0, 'severe': 0, 'no_travel': 10, 'unavailable': 0
                },
            },
            {
                'route_index': 1,
                'name': 'Route 2 (Safe Alternate)',
                'total_duration_minutes': 260.0,
                'weighted_risk_miles': 25.0,
                'average_risk_score': 28.0,
                'risk_breakdown_miles': {
                    'low': 75, 'moderate': 0, 'high': 25, 'severe': 0, 'no_travel': 0, 'unavailable': 0
                },
            },
        ]
        rec_idx, summary, details = recommend_safest_route(routes)
        self.assertEqual(rec_idx, 1)
        self.assertTrue(routes[0]['is_unsafe_no_travel'])
        self.assertFalse(routes[0]['is_recommended'])
        self.assertTrue(routes[1]['is_recommended'])
        self.assertEqual(details['recommendation_status'], 'RECOMMENDED_SAFE')
        self.assertIn('NO TRAVEL', details['comparisons'][0]['deciding_criterion'])

    def test_lexicographic_priority_1_fewest_severe_beats_all(self):
        routes = [
            {
                'route_index': 0,
                'name': 'Route 1',
                'total_duration_minutes': 200.0,
                'weighted_risk_miles': 20.0,
                'average_risk_score': 15.0,
                'risk_breakdown_miles': {'low': 90, 'moderate': 0, 'high': 0, 'severe': 10, 'no_travel': 0, 'unavailable': 0},
            },
            {
                'route_index': 1,
                'name': 'Route 2',
                'total_duration_minutes': 250.0,
                'weighted_risk_miles': 40.0,
                'average_risk_score': 45.0,
                'risk_breakdown_miles': {'low': 60, 'moderate': 0, 'high': 40, 'severe': 0, 'no_travel': 0, 'unavailable': 0},
            },
        ]
        rec_idx, _, details = recommend_safest_route(routes)
        self.assertEqual(rec_idx, 1)
        self.assertEqual(details['comparisons'][0]['deciding_criterion'], 'Fewest Severe Miles')

    def test_lexicographic_priority_2_tie_on_severe_fewest_high_wins(self):
        routes = [
            {
                'route_index': 0,
                'name': 'Route 1',
                'total_duration_minutes': 180.0,
                'weighted_risk_miles': 25.0,
                'average_risk_score': 20.0,
                'risk_breakdown_miles': {'low': 65, 'moderate': 0, 'high': 25, 'severe': 10, 'no_travel': 0, 'unavailable': 0},
            },
            {
                'route_index': 1,
                'name': 'Route 2',
                'total_duration_minutes': 220.0,
                'weighted_risk_miles': 30.0,
                'average_risk_score': 35.0,
                'risk_breakdown_miles': {'low': 40, 'moderate': 40, 'high': 10, 'severe': 10, 'no_travel': 0, 'unavailable': 0},
            },
        ]
        rec_idx, _, details = recommend_safest_route(routes)
        self.assertEqual(rec_idx, 1)
        self.assertEqual(details['comparisons'][0]['deciding_criterion'], 'Fewest High-Risk Miles')

    def test_lexicographic_priority_3_tie_on_severe_and_high_lowest_avg_risk_wins(self):
        routes = [
            {
                'route_index': 0,
                'name': 'Route 1',
                'total_duration_minutes': 190.0,
                'weighted_risk_miles': 20.0,
                'average_risk_score': 28.0,
                'risk_breakdown_miles': {'low': 50, 'moderate': 30, 'high': 10, 'severe': 10, 'no_travel': 0, 'unavailable': 0},
            },
            {
                'route_index': 1,
                'name': 'Route 2',
                'total_duration_minutes': 210.0,
                'weighted_risk_miles': 18.0,
                'average_risk_score': 19.5,
                'risk_breakdown_miles': {'low': 70, 'moderate': 10, 'high': 10, 'severe': 10, 'no_travel': 0, 'unavailable': 0},
            },
        ]
        rec_idx, _, details = recommend_safest_route(routes)
        self.assertEqual(rec_idx, 1)
        self.assertEqual(details['comparisons'][0]['deciding_criterion'], 'Lowest Average Risk Score')

    def test_lexicographic_priority_4_tie_on_all_safety_metrics_shortest_time_wins(self):
        routes = [
            {
                'route_index': 0,
                'name': 'Route 1',
                'total_duration_minutes': 240.0,
                'weighted_risk_miles': 10.0,
                'average_risk_score': 15.0,
                'risk_breakdown_miles': {'low': 80, 'moderate': 10, 'high': 10, 'severe': 0, 'no_travel': 0, 'unavailable': 0},
            },
            {
                'route_index': 1,
                'name': 'Route 2',
                'total_duration_minutes': 205.0,
                'weighted_risk_miles': 10.0,
                'average_risk_score': 15.0,
                'risk_breakdown_miles': {'low': 80, 'moderate': 10, 'high': 10, 'severe': 0, 'no_travel': 0, 'unavailable': 0},
            },
        ]
        rec_idx, _, details = recommend_safest_route(routes)
        self.assertEqual(rec_idx, 1)
        self.assertEqual(details['comparisons'][0]['deciding_criterion'], 'Shortest Travel Time')

    def test_exact_tie_on_all_criteria_resolves_deterministically(self):
        routes = [
            {
                'route_index': 0,
                'name': 'Route 1',
                'total_duration_minutes': 200.0,
                'weighted_risk_miles': 0.0,
                'average_risk_score': 10.0,
                'risk_breakdown_miles': {'low': 100, 'moderate': 0, 'high': 0, 'severe': 0, 'no_travel': 0, 'unavailable': 0},
            },
            {
                'route_index': 1,
                'name': 'Route 2',
                'total_duration_minutes': 200.0,
                'weighted_risk_miles': 0.0,
                'average_risk_score': 10.0,
                'risk_breakdown_miles': {'low': 100, 'moderate': 0, 'high': 0, 'severe': 0, 'no_travel': 0, 'unavailable': 0},
            },
        ]
        rec_idx, _, details = recommend_safest_route(routes)
        self.assertEqual(rec_idx, 0)
        self.assertEqual(details['comparisons'][0]['deciding_criterion'], 'Tie-Breaker (Route Order)')

    def test_all_routes_unsafe_returns_no_safe_route_and_does_not_recommend_any(self):
        routes = [
            {
                'route_index': i,
                'name': f'Route {i + 1}',
                'total_duration_minutes': 200.0 + i * 20,
                'weighted_risk_miles': 50.0 + i * 10,
                'average_risk_score': 75.0,
                'risk_breakdown_miles': {'low': 50, 'moderate': 0, 'high': 0, 'severe': 0, 'no_travel': 15 + i * 5, 'unavailable': 0},
            }
            for i in range(3)
        ]
        rec_idx, summary, details = recommend_safest_route(routes)
        self.assertIsNone(rec_idx)
        self.assertEqual(details['recommendation_status'], 'NO_SAFE_ROUTE')
        self.assertIsNone(details['recommended_route_id'])
        self.assertIn('NO SAFE ROUTE AVAILABLE', summary)
        self.assertTrue(all(not r['is_recommended'] for r in routes))
        self.assertTrue(all(r['is_unsafe_no_travel'] for r in routes))


class ControlledSafetyRuleVerificationTests(TestCase):
    """
    Isolated verification of all 7 controlled safety-rule scenarios and exact
    boundary conditions using mocked checkpoint weather dictionaries only.
    """

    @staticmethod
    def _mock_weather(wind_mph=0.0, rain_in_per_hr=0.0, snow_in_per_hr=0.0):
        return {
            'forecast_available': True,
            'wind_mph': wind_mph,
            'rain_in_per_hr': rain_in_per_hr,
            'snow_in_per_hr': snow_in_per_hr,
        }

    def test_case_1_wind_below_25_is_low(self):
        for wind in (0.0, 12.5, 24.0, 24.9):
            res = evaluate_checkpoint_risk(self._mock_weather(wind_mph=wind), load_weight=35000)
            self.assertEqual(res['wind_risk'], RISK_LOW)
            self.assertEqual(res['final_risk_tier'], RISK_LOW)

    def test_case_2_wind_25_to_34_is_moderate(self):
        for wind in (25.0, 29.5, 34.0, 34.9):
            res = evaluate_checkpoint_risk(self._mock_weather(wind_mph=wind), load_weight=35000)
            self.assertEqual(res['wind_risk'], RISK_MODERATE)
            self.assertEqual(res['final_risk_tier'], RISK_MODERATE)

    def test_case_3_wind_35_to_44_with_load_above_40000_is_severe(self):
        for wind in (35.0, 39.5, 44.0, 44.9):
            res_over = evaluate_checkpoint_risk(self._mock_weather(wind_mph=wind), load_weight=40001)
            self.assertEqual(res_over['wind_risk'], RISK_HIGH)
            self.assertEqual(res_over['load_weight_rule_risk'], RISK_SEVERE)
            self.assertEqual(res_over['final_risk_tier'], RISK_SEVERE)

            res_exact = evaluate_checkpoint_risk(self._mock_weather(wind_mph=wind), load_weight=40000)
            self.assertIsNone(res_exact['load_weight_rule_risk'])
            self.assertEqual(res_exact['final_risk_tier'], RISK_HIGH)

    def test_case_4_wind_45_to_54_with_load_above_30000_is_no_travel(self):
        for wind in (45.0, 49.0, 54.0, 54.9):
            res_over = evaluate_checkpoint_risk(self._mock_weather(wind_mph=wind), load_weight=30001)
            self.assertEqual(res_over['wind_risk'], RISK_SEVERE)
            self.assertEqual(res_over['load_weight_rule_risk'], RISK_NO_TRAVEL)
            self.assertEqual(res_over['final_risk_tier'], RISK_NO_TRAVEL)

            res_exact = evaluate_checkpoint_risk(self._mock_weather(wind_mph=wind), load_weight=30000)
            self.assertIsNone(res_exact['load_weight_rule_risk'])
            self.assertEqual(res_exact['final_risk_tier'], RISK_SEVERE)

    def test_case_5_wind_55_plus_for_any_load_is_no_travel(self):
        for wind in (55.0, 62.0):
            for weight in (0, 15000, 30000, 45000):
                res = evaluate_checkpoint_risk(self._mock_weather(wind_mph=wind), load_weight=weight)
                self.assertEqual(res['wind_risk'], RISK_NO_TRAVEL)
                self.assertEqual(res['load_weight_rule_risk'], RISK_NO_TRAVEL)
                self.assertEqual(res['final_risk_tier'], RISK_NO_TRAVEL)

    def test_case_6_rainfall_exact_thresholds(self):
        cases = [
            (0.09, RISK_LOW),
            (0.10, RISK_MODERATE),
            (0.24, RISK_MODERATE),
            (0.25, RISK_HIGH),
            (0.49, RISK_HIGH),
            (0.50, RISK_SEVERE),
            (1.00, RISK_SEVERE),
            (1.01, RISK_NO_TRAVEL),
        ]
        for rain, expected in cases:
            res = evaluate_checkpoint_risk(self._mock_weather(rain_in_per_hr=rain), load_weight=35000)
            self.assertEqual(res['rainfall_risk'], expected, f'rain={rain}')
            self.assertEqual(res['final_risk_tier'], expected, f'rain={rain}')

    def test_case_7_snowfall_exact_thresholds(self):
        cases = [
            (0.49, RISK_LOW),
            (0.5, RISK_MODERATE),
            (0.99, RISK_MODERATE),
            (1.0, RISK_HIGH),
            (1.99, RISK_HIGH),
            (2.0, RISK_SEVERE),
            (3.0, RISK_SEVERE),
            (3.01, RISK_NO_TRAVEL),
        ]
        for snow, expected in cases:
            res = evaluate_checkpoint_risk(self._mock_weather(snow_in_per_hr=snow), load_weight=35000)
            self.assertEqual(res['snowfall_risk'], expected, f'snow={snow}')
            self.assertEqual(res['final_risk_tier'], expected, f'snow={snow}')
