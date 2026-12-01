# Reconciliation

Rebuilt from the raw exports with the rules in `pipeline/clean/rules.py`, against the numbers the site shows today.

## Cleaning funnel

| Step | Rows left |
| --- | ---: |
| raw event rows | 685,850 |
| audio events that close a play | 453,504 |
| with a start time and a song name | 448,242 |
| after dropping repeated event ids | 448,242 |
| played 30 seconds or more | 333,346 |
| after merging the same song on two devices | 330,835 |

## Lifetime

| Metric | Published | Rebuilt | Gap |
| --- | ---: | ---: | ---: |
| plays | 329,047.0 | 330,835.0 | +0.54% |
| hours | 17,262.3 | 17,045.1 | -1.26% |
| songs | 31,750.0 | 30,954.0 | -2.51% |
| artists | 8,717.0 | 8,434.0 | -3.25% |
| days_listened | 3,741.0 | 3,755.0 | +0.37% |
| total_days | 4,130.0 | 4,130.0 | +0.00% |
| skip_rate | 15.2 | 15.8 | +3.95% |
| artist_coverage | 97.9 | 98.5 | +0.61% |
| genre_coverage | 93.1 | 96.8 | +3.97% |

## By year

| Metric | Published | Rebuilt | Gap |
| --- | ---: | ---: | ---: |
| 2015 plays | 8,055.0 | 8,104.0 | +0.61% |
| 2015 hours | 447.1 | 443.3 | -0.85% |
| 2016 plays | 16,507.0 | 16,738.0 | +1.40% |
| 2016 hours | 856.9 | 847.1 | -1.14% |
| 2017 plays | 24,060.0 | 24,140.0 | +0.33% |
| 2017 hours | 1,250.5 | 1,231.0 | -1.56% |
| 2018 plays | 23,415.0 | 23,563.0 | +0.63% |
| 2018 hours | 1,263.2 | 1,244.2 | -1.50% |
| 2019 plays | 12,423.0 | 12,723.0 | +2.41% |
| 2019 hours | 707.0 | 708.1 | +0.16% |
| 2020 plays | 34,148.0 | 34,475.0 | +0.96% |
| 2020 hours | 1,948.8 | 1,939.3 | -0.49% |
| 2021 plays | 29,823.0 | 30,053.0 | +0.77% |
| 2021 hours | 1,557.2 | 1,543.2 | -0.90% |
| 2022 plays | 25,084.0 | 25,244.0 | +0.64% |
| 2022 hours | 1,145.4 | 1,115.9 | -2.58% |
| 2023 plays | 51,805.0 | 51,918.0 | +0.22% |
| 2023 hours | 2,886.9 | 2,860.1 | -0.93% |
| 2024 plays | 56,874.0 | 56,758.0 | -0.20% |
| 2024 hours | 2,919.7 | 2,872.6 | -1.61% |
| 2025 plays | 22,312.0 | 22,573.0 | +1.17% |
| 2025 hours | 1,106.1 | 1,096.0 | -0.91% |
| 2026 plays | 24,541.0 | 24,546.0 | +0.02% |
| 2026 hours | 1,173.3 | 1,144.2 | -2.48% |

## Workouts

| Metric | Published | Rebuilt | Gap |
| --- | ---: | ---: | ---: |
| plays inside a workout | 34,578.0 | 30,318.0 | -12.32% |
| workouts with music | 3,181.0 | 3,018.0 | -5.12% |
| music minutes in workouts | 83,485.0 | 81,128.0 | -2.82% |

## Books

| Metric | Published | Rebuilt | Gap |
| --- | ---: | ---: | ---: |
| books | 764.0 | 724.0 | -5.24% |
| books in both | 764.0 | 724.0 | -5.24% |
| same shelf (of shared) | 724.0 | 724.0 | +0.00% |
| same title and series (of shared) | 724.0 | 724.0 | +0.00% |

## Sensitivity

The rules in use are 30 seconds and no padding.

| Minimum play | Workout padding | Plays | Plays in workouts | Workouts with music |
| ---: | ---: | ---: | ---: | ---: |
| 10 s | 0 s | 364,425 | 35,647 | 3,164 |
| 10 s | 120 s | 364,425 | 39,007 | 3,454 |
| 30 s | 0 s | 330,835 | 30,318 | 3,018 |
| 30 s | 120 s | 330,835 | 33,124 | 3,296 |
| 60 s | 0 s | 299,901 | 26,466 | 2,874 |
| 60 s | 120 s | 299,901 | 28,763 | 3,137 |

## Reading the gaps

- Plays land within 0.6% of the published total and hours within 1.3%.
- The earlier pass did not record its rules, so the remaining gaps cannot be assigned to one cause. The workout counts differ most; the sensitivity table shows how far the two judgement-call rules move them.
- Books match exactly for every book in the Goodreads export. The other published books were added by hand.
