# Changelog

## Unreleased

### Bug Fixes

* **settings:** Command-line jobs (`download`, `process`, `m3u`, ...) now apply stored settings overrides, such as API keys corrected from the interface, instead of silently using the file/environment values. `settings.Effective()` now logs a warning when overrides cannot be read. Deployments whose stored overrides differ from their file/environment values will see jobs switch to the stored values.

## [1.9.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.8.0...v1.9.0) (2026-12-24)


### Features

* multi-select suggestion filters, ranking size setting and settings and mobile fixes ([#116](https://github.com/germainlefebvre4/stalkerr/issues/116)) ([79de16a](https://github.com/germainlefebvre4/stalkerr/commit/79de16a6133abafb857f12bdefa1eec63c0e7800))

## [1.8.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.7.2...v1.8.0) (2026-12-23)


### Features

* **downloads:** re-download a file Radarr or Sonarr no longer has ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))
* **ratings:** show the IMDb score on its badge ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))
* **ui:** close side panels with the back gesture on mobile ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))
* **ui:** link title panels to their Seerr page ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))


### Bug Fixes

* **ui:** keep the mobile bottom bar in place while content scrolls ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))
* **ui:** probe health under /api/v1 so the sidebar indicator reaches the API ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))
* **ui:** run the title hero edge to edge as the head of its side panel ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))
* **ui:** scroll back to the top on pagination and navigation clicks ([312931a](https://github.com/germainlefebvre4/stalkerr/commit/312931aa9536f9b549b013297fa934dfaba44422))

## [1.7.2](https://github.com/germainlefebvre4/stalkerr/compare/v1.7.1...v1.7.2) (2026-12-22)


### Bug Fixes

* ship public/ assets in the frontend image ([b4c922e](https://github.com/germainlefebvre4/stalkerr/commit/b4c922e6c96ca0a652a3644bb1e36a57ef1242a8))


### Performance Improvements

* **api:** speed up the By series playlist view ([#112](https://github.com/germainlefebvre4/stalkerr/issues/112)) ([b4c922e](https://github.com/germainlefebvre4/stalkerr/commit/b4c922e6c96ca0a652a3644bb1e36a57ef1242a8))

## [1.7.1](https://github.com/germainlefebvre4/stalkerr/compare/v1.7.0...v1.7.1) (2026-12-22)


### Bug Fixes

* polish the redesigned dashboard ([#107](https://github.com/germainlefebvre4/stalkerr/issues/107)) ([c92ceb6](https://github.com/germainlefebvre4/stalkerr/commit/c92ceb6cbabb0027984327da5da88a8dc12c7e75))

## [1.7.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.6.1...v1.7.0) (2026-12-21)


### Features

* **dev:** add per-component restart and stop/start actions for wt instances ([#102](https://github.com/germainlefebvre4/stalkerr/issues/102)) ([c91b851](https://github.com/germainlefebvre4/stalkerr/commit/c91b8517439428e1b81620419c7a8e8e65fac847))
* show Rotten Tomatoes and TMDB ratings in the track details panel ([#101](https://github.com/germainlefebvre4/stalkerr/issues/101)) ([0017994](https://github.com/germainlefebvre4/stalkerr/commit/0017994c763a8be102f3b0ca5f0c17479b7a25c0))
* **suggestions:** add a Suggestions page ranking well-rated titles you do not own yet ([#103](https://github.com/germainlefebvre4/stalkerr/issues/103)) ([65c9241](https://github.com/germainlefebvre4/stalkerr/commit/65c9241f2d6730173d8aa4188b861ff174841607))
* **suggestions:** renew the Best rated list (dismiss, Discoveries, genre/decade) ([#105](https://github.com/germainlefebvre4/stalkerr/issues/105)) ([c7bce56](https://github.com/germainlefebvre4/stalkerr/commit/c7bce56dbb15db777e26ba8c9f096e7f8b6d2529))


### Bug Fixes

* **chart:** add activeDeadlineSeconds to cronjobs ([#96](https://github.com/germainlefebvre4/stalkerr/issues/96)) ([79f6acf](https://github.com/germainlefebvre4/stalkerr/commit/79f6acf5433dafcef48f2af225438f609d07eaa5))
* **frontend:** recover from expired proxy auth session in PWA ([#98](https://github.com/germainlefebvre4/stalkerr/issues/98)) ([16a7ee0](https://github.com/germainlefebvre4/stalkerr/commit/16a7ee028f3ba007e1993ccd40b0a108970fc0c0))

## [1.6.1](https://github.com/germainlefebvre4/stalkerr/compare/v1.6.0...v1.6.1) (2026-11-17)


### Bug Fixes

* **docker:** use floating golang 1.26 image to satisfy go.mod toolchain ([#94](https://github.com/germainlefebvre4/stalkerr/issues/94)) ([a9891f1](https://github.com/germainlefebvre4/stalkerr/commit/a9891f1892e7a04649dcaf1fc9a0a0dc90f5e835))

## [1.6.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.5.0...v1.6.0) (2026-11-17)


### Features

* **dev:** add isolated per-worktree dev instances (make wt-up/down) ([#89](https://github.com/germainlefebvre4/stalkerr/issues/89)) ([cc0ef23](https://github.com/germainlefebvre4/stalkerr/commit/cc0ef234fd3d8ad892c82574ceb735fda0052a28))


### Bug Fixes

* **downloads:** Fix force download recovery ([#78](https://github.com/germainlefebvre4/stalkerr/issues/78)) ([bee51f7](https://github.com/germainlefebvre4/stalkerr/commit/bee51f7c485193db60130033b4896c83efeaeeb3))
* **integrations:** Update jellyfin auth header ([#82](https://github.com/germainlefebvre4/stalkerr/issues/82)) ([17b8933](https://github.com/germainlefebvre4/stalkerr/commit/17b8933cf6412514338dbfd7baef810e0f96d95a))

## [1.5.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.4.0...v1.5.0) (2026-10-23)


### Features

* **arr-suite:** Arr file state axes ([#74](https://github.com/germainlefebvre4/stalkerr/issues/74)) ([9cda047](https://github.com/germainlefebvre4/stalkerr/commit/9cda0470eb94d079bf08339692c33a28fe226bc5))
* **downloads:** Downloads hide cancelled and search ([f918ca7](https://github.com/germainlefebvre4/stalkerr/commit/f918ca799bdb7026c5f7732ddef04dcae1a74907))
* **errors:** Surface duplicate downloads ([da7d43e](https://github.com/germainlefebvre4/stalkerr/commit/da7d43e1e01cb055708ad71e78a1ba0d3c4c40e6))
* **local-dev:** Frontend port makefile override ([3539730](https://github.com/germainlefebvre4/stalkerr/commit/353973023e95ff34f88e13d50c09fb901ad7564a))
* **local-dev:** Frontend port makefile override ([e865e22](https://github.com/germainlefebvre4/stalkerr/commit/e865e2278c25a02816c4a981e91ff2c02dcd7187))


### Bug Fixes

* **arr-suite:** Raise arr-list timeouts ([#72](https://github.com/germainlefebvre4/stalkerr/issues/72)) ([7505429](https://github.com/germainlefebvre4/stalkerr/commit/75054290b6300a1ecc541e87afb9a366289e17a0))
* **cli:** Fix cli settings overrides ([2474879](https://github.com/germainlefebvre4/stalkerr/commit/2474879f670513f3c9118719dd20c336684c6906))
* **download:** Keep one duplicate download ([43723da](https://github.com/germainlefebvre4/stalkerr/commit/43723dad9b05a80c8b55d615e05d49579469eeba))

## [1.4.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.3.0...v1.4.0) (2026-09-17)


### Features

* **download:** Add adaptive download throttling ([#53](https://github.com/germainlefebvre4/stalkerr/issues/53)) ([e35664f](https://github.com/germainlefebvre4/stalkerr/commit/e35664fe6496126e446f7d4ec2c4c628de48f9c1))


### Bug Fixes

* **arr-suite:** Add arr missing status filter ([#57](https://github.com/germainlefebvre4/stalkerr/issues/57)) ([33be621](https://github.com/germainlefebvre4/stalkerr/commit/33be6219402c552a7b755eccbcddd864d39520ee))
* **arr-suite:** Link arr-suite summary cards ([#56](https://github.com/germainlefebvre4/stalkerr/issues/56)) ([2aab8c4](https://github.com/germainlefebvre4/stalkerr/commit/2aab8c45023b0b9ac548ad94bc1c8a56e3afeaa4))
* **playlist:** Scope season range to latest run ([#55](https://github.com/germainlefebvre4/stalkerr/issues/55)) ([20d7899](https://github.com/germainlefebvre4/stalkerr/commit/20d78996b2b42a0b0f206e77d2611504d03bd96b))

## [1.3.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.2.0...v1.3.0) (2026-09-16)


### Features

* **settings:** Add combined filter test drawer ([#52](https://github.com/germainlefebvre4/stalkerr/issues/52)) ([ad568ed](https://github.com/germainlefebvre4/stalkerr/commit/ad568edb027e52ba7efcb0ec4e49543608af88c2))
* **settings:** Add filter dry-run ([#49](https://github.com/germainlefebvre4/stalkerr/issues/49)) ([4c7f6d2](https://github.com/germainlefebvre4/stalkerr/commit/4c7f6d20725ee35c6fc16f5a15ff4749e1cb379b))

## [1.2.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.1.0...v1.2.0) (2026-09-15)


### Features

* **settings:** App settings overrides ([#44](https://github.com/germainlefebvre4/stalkerr/issues/44)) ([c6fbb49](https://github.com/germainlefebvre4/stalkerr/commit/c6fbb49d10cec86092154de0de76585d4822b2bb))

## [1.1.0](https://github.com/germainlefebvre4/stalkerr/compare/v1.0.0...v1.1.0) (2026-09-13)


### Features

* **notifications:** Add ntfy notifications ([#41](https://github.com/germainlefebvre4/stalkerr/issues/41)) ([e941d68](https://github.com/germainlefebvre4/stalkerr/commit/e941d68f7dbc663c3fbc2e9ac73fa38264ebb145))


### Bug Fixes

* **download:** Fix duplicate content redownload ([#43](https://github.com/germainlefebvre4/stalkerr/issues/43)) ([d0eae08](https://github.com/germainlefebvre4/stalkerr/commit/d0eae0851dda43c4356a6ee15735ca388d184d8b))
* **settings:** Move health language filters in system drawer ([#38](https://github.com/germainlefebvre4/stalkerr/issues/38)) ([2f0d85a](https://github.com/germainlefebvre4/stalkerr/commit/2f0d85a3348e7d06e1520ae2f8f8b21437ffa6b1))
* **settings:** Move health language filters in system drawer ([#40](https://github.com/germainlefebvre4/stalkerr/issues/40)) ([3711441](https://github.com/germainlefebvre4/stalkerr/commit/3711441eb6d255e14ee5c4b939ad107f0cf3c093))

## 1.0.0 (2026-09-11)


### Features

* Add i18n Support ([8f71dcb](https://github.com/germainlefebvre4/stalkerr/commit/8f71dcb55a742d0b87ed633982ae5b951df70aa6))
* **arr-suite:** Radarr-sonarr match filters and counts ([a06b098](https://github.com/germainlefebvre4/stalkerr/commit/a06b098deccc421428d68b4be3cda073907d1c46))
* **arr-suite:** Radarr-sonarr occurrence detail drawer ([4addea9](https://github.com/germainlefebvre4/stalkerr/commit/4addea97b3214fab3367da49f1d9476725388f09))
* **arr-suite:** Radarr-sonarr occurrence pipeline state ([26976de](https://github.com/germainlefebvre4/stalkerr/commit/26976de2e8f8bf677a08563de49abd232f89b57a))
* **arr-suite:** Radarr-sonarr sidepanel ux ([64c24e6](https://github.com/germainlefebvre4/stalkerr/commit/64c24e64e987edb500b47775bed42be1555f94a7))
* **arr-suite:** Radarr-sonarr tab persistence icons ([c83a35d](https://github.com/germainlefebvre4/stalkerr/commit/c83a35db8921106453fadab370fab3b6f635d4c2))
* **arr-suite:** Radarr-sonarr tab persistence icons ([436d60c](https://github.com/germainlefebvre4/stalkerr/commit/436d60c9a82819d0a01582eda4894ab5ef35fd4c))
* **arr-suite:** Radarr-sonarr tabs search ([e9b69da](https://github.com/germainlefebvre4/stalkerr/commit/e9b69da69c86cb04048ae2ba61080e55eb6bcfd7))
* **arr:** Radarr Sonarr monitoring view ([bb51add](https://github.com/germainlefebvre4/stalkerr/commit/bb51add7cf2f01e2b13f98b4314a25a8561555da))
* **arr:** Radarr Sonarr monitoring view ([810a003](https://github.com/germainlefebvre4/stalkerr/commit/810a00348f096b6f97940a56ae98fc088edf3fdc))
* **arr:** Radarr Sonarr monitoring view ([710b140](https://github.com/germainlefebvre4/stalkerr/commit/710b140f50c667400efc9e542adbeb1426614140))
* **backend:** Inify radarr-sonarr download ([342d5c3](https://github.com/germainlefebvre4/stalkerr/commit/342d5c33b23cbdc5c29d4eb9db2da7c2f4973939))
* **backend:** Unify radarr-sonarr download ([22b4f46](https://github.com/germainlefebvre4/stalkerr/commit/22b4f462f2266740a2f19aa79c5b69a0737caf3c))
* **backend:** Unify radarr-sonarr download ([0fc5cab](https://github.com/germainlefebvre4/stalkerr/commit/0fc5cab69f2e63af89c96e470e377c5100699e4c))
* change helm-chart-stalkeer ([0732f8e](https://github.com/germainlefebvre4/stalkerr/commit/0732f8ec096ca5a94003259d6c1b0baa65b59b61))
* **cmd:** Enrich tvdb id from tmdb ([d44d87d](https://github.com/germainlefebvre4/stalkerr/commit/d44d87de63df7b7fc03f4fb702f3efc7768a23aa))
* **dashboard:** Improve dashboard stat cards UI ([7b3cc47](https://github.com/germainlefebvre4/stalkerr/commit/7b3cc47dda5d7081304b5058b4371a7747a250a2))
* **dir:** Get sonarr/radarr dir to download to ([1d608dd](https://github.com/germainlefebvre4/stalkerr/commit/1d608dd93827a7a3667e4312b812b33c00e98488))
* downlaod feature ([895cbc1](https://github.com/germainlefebvre4/stalkerr/commit/895cbc1daff7243265ca6f2ebcd17c74c753f437))
* downlaod feature 2 ([349512f](https://github.com/germainlefebvre4/stalkerr/commit/349512f02860c94377a33d85a49f679b2cd1efcc))
* downlaod in right dir ([e6412d4](https://github.com/germainlefebvre4/stalkerr/commit/e6412d4cbdfdb0127a7b32fbaf3d1535b625d445))
* download ([75e1fed](https://github.com/germainlefebvre4/stalkerr/commit/75e1fed9754dfc432beb6d6d13f8a76bfcbc6c6c))
* **download:** Compact downloads mobile cards ([6c71aaa](https://github.com/germainlefebvre4/stalkerr/commit/6c71aaa0838347776e388f703eb2fee8aa9e45c4))
* **download:** Download completion date ([8b93066](https://github.com/germainlefebvre4/stalkerr/commit/8b930660331e3471699546d475bb6c6f418d896c))
* **download:** Download tier2 strict upgrade ([353451e](https://github.com/germainlefebvre4/stalkerr/commit/353451ec4befbbd053eaa72a5ab376717da52cc3))
* **download:** Download tier2 strict upgrade ([3b38cd0](https://github.com/germainlefebvre4/stalkerr/commit/3b38cd0189d8f3b084c767f602c2b79e2252272a))
* **download:** Downloads empty file guard ([9e83578](https://github.com/germainlefebvre4/stalkerr/commit/9e835781bef72eeede0596a1160afb16376ba017))
* **download:** Downloads errors tab ([3e71bfe](https://github.com/germainlefebvre4/stalkerr/commit/3e71bfe5d1c612a427d7482b4d3fb4d4f1518287))
* **download:** Downloads errors tab ([7c241b8](https://github.com/germainlefebvre4/stalkerr/commit/7c241b873f3216e0c5ba2184290858ef5bb41cf1))
* **download:** Downloads errors tab ([6a9f732](https://github.com/germainlefebvre4/stalkerr/commit/6a9f73289ad61744986e693bcc22e5ee2204a2d0))
* **download:** Downloads target staging path ([ceaeec2](https://github.com/germainlefebvre4/stalkerr/commit/ceaeec251444cca0bee502e4615ed38def833eae))
* **download:** Reconcile radarr-sonarr download paths ([bf48df7](https://github.com/germainlefebvre4/stalkerr/commit/bf48df7f8cdf4da779166c7c8be3fa1bd9cb3a68))
* **download:** Rename parent download directory ([c3cf1ce](https://github.com/germainlefebvre4/stalkerr/commit/c3cf1ced41e6570bca09b165b5abb90aacf3c023))
* Downloads summary sidepanel ([1fedfaf](https://github.com/germainlefebvre4/stalkerr/commit/1fedfafd3610c08ab9e470e44b37188ab53e3126))
* Downloads UI Compact Persistence ([c9503f9](https://github.com/germainlefebvre4/stalkerr/commit/c9503f920a3db024db765833ac1fef0c0bdb0e26))
* **downloads:** Downloads manual refresh pagination ([d228db0](https://github.com/germainlefebvre4/stalkerr/commit/d228db0de87e3f4f57f6b0e6f5830965701cd65f))
* **downloads:** Processing items sidepanel ([6be16be](https://github.com/germainlefebvre4/stalkerr/commit/6be16be4fd6f2dea1fea22715ff6f8eb1a5631a9))
* **download:** Tag download filenames quality lang ([9be6d7c](https://github.com/germainlefebvre4/stalkerr/commit/9be6d7c0b9b8860287e4d7b639f0e18141f823ab))
* Enrich Downloads Display ([a687930](https://github.com/germainlefebvre4/stalkerr/commit/a687930ca5ce5e9e3204e1b6a0e0b56eaa6ff5cc))
* **frontend:** Mobile Responsive UI ([#3](https://github.com/germainlefebvre4/stalkerr/issues/3)) ([d70baa7](https://github.com/germainlefebvre4/stalkerr/commit/d70baa75943e01032212e80856ece8c83439e7ff))
* Helm Chart Stalkeer ([6f60ad8](https://github.com/germainlefebvre4/stalkerr/commit/6f60ad8c68fac1c19061169fe42e1a65260cfd67))
* **helm:** Define CronJob timeZone ([4317607](https://github.com/germainlefebvre4/stalkerr/commit/43176076aa8f322ffc0599f0ec3bf8c6672ec5c6))
* **helm:** Update current default config ([1164fcf](https://github.com/germainlefebvre4/stalkerr/commit/1164fcff01744577de124ca5be31f9bf05aab46f))
* **helm:** Update current default config ([96041d4](https://github.com/germainlefebvre4/stalkerr/commit/96041d4ff68116011fadcbae1c4f27541ddeafbc))
* M3U Playlist Advanced Filtering ([3c21434](https://github.com/germainlefebvre4/stalkerr/commit/3c214346f2ba75c9c4de11b75d13f4c71b0c2f73))
* M3U Playlist Sidepanel ([c97b01c](https://github.com/germainlefebvre4/stalkerr/commit/c97b01c7901d7a57db5df48bac399665de3bf175))
* **m3u-playlist:** Add remote file size in sidepanel ([#13](https://github.com/germainlefebvre4/stalkerr/issues/13)) ([4377196](https://github.com/germainlefebvre4/stalkerr/commit/43771963f5adc6a79be9125b70d90be7b4ba1396))
* **m3u-playlist:** Collapsible mobile playlist filters ([1902afe](https://github.com/germainlefebvre4/stalkerr/commit/1902afe67119c38ca4dac1bb8f6fec370799d089))
* **m3u:** Add download and archive playlists ([3be376d](https://github.com/germainlefebvre4/stalkerr/commit/3be376d2f0230965672add02275a25c299563701))
* move dir ([ca80e4d](https://github.com/germainlefebvre4/stalkerr/commit/ca80e4dafd065c73e614a6a83235dd3bde02eb5d))
* New change m3u-quality-preference ([39e2d9b](https://github.com/germainlefebvre4/stalkerr/commit/39e2d9bec044c42806797ad66e8c82fd959fbb60))
* New change monitor-download-url-status ([bd7f5d6](https://github.com/germainlefebvre4/stalkerr/commit/bd7f5d6b317a7365e6653c9fddad614385a6c289))
* Playlist Pagination Limit Config ([b4afdea](https://github.com/germainlefebvre4/stalkerr/commit/b4afdea5490c91be6fddf78ac915833530f6df5e))
* **playlist:** add server-side sorting to the playlist table ([#6](https://github.com/germainlefebvre4/stalkerr/issues/6)) ([a5174d8](https://github.com/germainlefebvre4/stalkerr/commit/a5174d821e93072c8f961370c9f0b51b8b681fbb))
* **playlist:** Filter group expand latest run ([314f0ca](https://github.com/germainlefebvre4/stalkerr/commit/314f0ca55a26ecabe2d2e11faf68b127cdaa3924))
* **playlist:** Force download media occurrence ([85b413b](https://github.com/germainlefebvre4/stalkerr/commit/85b413b8282b51424aed6798a883b1d8c0452578))
* **playlist:** Force download media occurrence ([6dee7c9](https://github.com/germainlefebvre4/stalkerr/commit/6dee7c97be92f36b50a065d7afd562bf88a4e803))
* **playlist:** Manual override dialog current match visibility ([279acc3](https://github.com/germainlefebvre4/stalkerr/commit/279acc31d78bbe51309de599fcec4201d7395dda))
* **playlist:** Playlist grouped media view ([eff843b](https://github.com/germainlefebvre4/stalkerr/commit/eff843b2875f98019ba51425b98945e3bc1a7a87))
* **playlist:** Split processed downloaded status ([a9e5691](https://github.com/germainlefebvre4/stalkerr/commit/a9e5691fe42eef828708b1f5cf1152307280eb6f))
* **playlist:** Split processed downloaded status ([39b6d96](https://github.com/germainlefebvre4/stalkerr/commit/39b6d964cfebb571b1c227937f39fb16b98e1bfa))
* **playlist:** Track details action bar ([ecf3c79](https://github.com/germainlefebvre4/stalkerr/commit/ecf3c799eeecc9e925da09c3fbd064abeeb8d41b))
* **process:** Link processing run items ([49d267f](https://github.com/germainlefebvre4/stalkerr/commit/49d267f247d1d88a5aed5d47cea86446b4f44af5))
* **process:** Link processing run items ([fef6b91](https://github.com/germainlefebvre4/stalkerr/commit/fef6b9179b6efbf7fa461306cdc710606e96bf46))
* resume downlaod feature 3 ([78f3347](https://github.com/germainlefebvre4/stalkerr/commit/78f3347e7ef34a510c6117ede43535f69d42a4bd))
* Setup frontend ([bd9e8a2](https://github.com/germainlefebvre4/stalkerr/commit/bd9e8a208e4d115e1c408e88f0dd2dfd9e1035b9))
* **sidepanel:** Add Tmdb Metadata Sidepanel ([#12](https://github.com/germainlefebvre4/stalkerr/issues/12)) ([5c26519](https://github.com/germainlefebvre4/stalkerr/commit/5c2651994c56c7cd62a056aef0d91c6a7bec5f53))
* **tasks:** Dev All Tasks ([8dedf8d](https://github.com/germainlefebvre4/stalkerr/commit/8dedf8dc763b21227f801b07f8a4287d91d21f0a))
* **tasks:** Dev Tasks 1.x ([6432f77](https://github.com/germainlefebvre4/stalkerr/commit/6432f77c807dcf1f5b0b45cc780df30b401016ed))
* **tasks:** Dev tmdb Tasks ([1c22736](https://github.com/germainlefebvre4/stalkerr/commit/1c2273692476da6f88ec0fb28ff772bd326e0a9f))
* **tmdb:** Set throttler for tmdb api calls ([4b68e14](https://github.com/germainlefebvre4/stalkerr/commit/4b68e1486370edb5e9a952977a55dd5362d630b5))


### Bug Fixes

* **arr-suite:** Fix radarr-sonarr summary overlap ([0ed1481](https://github.com/germainlefebvre4/stalkerr/commit/0ed148150aee9c96fc1deec73aa379749a178b71))
* **dashboard:** Add home dashboard ([c5068b9](https://github.com/germainlefebvre4/stalkerr/commit/c5068b915a86f5ab365316af58470669a19fe705))
* **deps:** Frontend dev environment ([f4b558f](https://github.com/germainlefebvre4/stalkerr/commit/f4b558f9a7491d15c851117377f436163db039b2))
* **download:** Cancel download occurrence ([638e842](https://github.com/germainlefebvre4/stalkerr/commit/638e84236ad54ad2b540c1979ecef40b27f4bf4b))
* **download:** Dedupe tier streams ([be0df5b](https://github.com/germainlefebvre4/stalkerr/commit/be0df5b16f9836fd974d71853f823c167f3bbcbf))
* **download:** Defer force download to cron ([d40ad19](https://github.com/germainlefebvre4/stalkerr/commit/d40ad1959c9953023fa73fc4366adfc70d2638bd))
* **download:** Download status badge display ([809d7d3](https://github.com/germainlefebvre4/stalkerr/commit/809d7d3975f71c6d068616bebca48e72d26fd819))
* **download:** Skip monitored check on resume ([5bd272f](https://github.com/germainlefebvre4/stalkerr/commit/5bd272f43101b82699546eb91ec1aae3a6aad964))
* **download:** Stale download error status ([67a7c17](https://github.com/germainlefebvre4/stalkerr/commit/67a7c17c3aca9e34fa3dfda4d030e30b521f8f0f))
* **download:** Use sonarr/radarr path to download file ([7f0df29](https://github.com/germainlefebvre4/stalkerr/commit/7f0df29d5704db7aa096887256c02f62ec3889ea))
* **errors:** Fix year mismatch embedded title year ([6112412](https://github.com/germainlefebvre4/stalkerr/commit/6112412de1ecdaaca5b1cd2060e17668bda3a39c))
* filter ok ([22e9087](https://github.com/germainlefebvre4/stalkerr/commit/22e90877bca1bdfe252f5ef82f003ff7329c31e0))
* **frontend:** Tmdb Manual Season Parsing ([#11](https://github.com/germainlefebvre4/stalkerr/issues/11)) ([af1ee23](https://github.com/germainlefebvre4/stalkerr/commit/af1ee2301f0edf4064067d643bea6c78e8aec0d4))
* Improve Playlist UX ([2eafed6](https://github.com/germainlefebvre4/stalkerr/commit/2eafed6bf044292668c79770595cccab9ab9dd43))
* **logger:** Update logger for all code ([4553176](https://github.com/germainlefebvre4/stalkerr/commit/455317628bd7e9cffa587769b991fd61bb9d28b5))
* Make build ([bdb9d1b](https://github.com/germainlefebvre4/stalkerr/commit/bdb9d1b2b016587e037936e103b13abdeece5a84))
* **mobile:** Collapsible mobile stats header ([4416d60](https://github.com/germainlefebvre4/stalkerr/commit/4416d6031ce06463f4db7413819d23728eb2df89))
* **mobile:** Collapsible mobile stats header ([25cf755](https://github.com/germainlefebvre4/stalkerr/commit/25cf755ebda545b478cba8a7068cfc19d4ea4898))
* **mobile:** Downloads responsive status badges ([923b5ec](https://github.com/germainlefebvre4/stalkerr/commit/923b5eca1ddbc12d11f24e61dd5c0bf88db646aa))
* **mobile:** Fix mobile card hover shadow ([a6e1536](https://github.com/germainlefebvre4/stalkerr/commit/a6e1536dc2b39c1df6d4fb113a6ab464d251d3d4))
* **mobile:** Mobile fullbleed tab content ([e539e7e](https://github.com/germainlefebvre4/stalkerr/commit/e539e7e0d83b1df2b973904efb51bb7082ee7f75))
* **mobile:** Mobile fullbleed tab content ([930ae68](https://github.com/germainlefebvre4/stalkerr/commit/930ae68b00f57f8f42fbd16a14bf41bf3f18d63d))
* Parallel config + arg merging ([5ecb297](https://github.com/germainlefebvre4/stalkerr/commit/5ecb297a212a3d22de50ddb2bcd133bd7726ee31))
* **parser:** Remove m3u legacy file path ([5822d8b](https://github.com/germainlefebvre4/stalkerr/commit/5822d8bfb37348b2c1c75659ce1e6fd14bc42369))
* Persist UI state on refresh tab + Downloads filters ([#2](https://github.com/germainlefebvre4/stalkerr/issues/2)) ([1369abf](https://github.com/germainlefebvre4/stalkerr/commit/1369abf10343ef54d746c348a647d27fe123c6c7))
* **playlist:** Grouped view expand sidepanel ([19108a3](https://github.com/germainlefebvre4/stalkerr/commit/19108a30cefdef4ab525063187682a769c97ca28))
* **playlist:** Playlist content filter tabs ([94e5b80](https://github.com/germainlefebvre4/stalkerr/commit/94e5b80aa93a20c388f653e63049b4aa56117d0a))
* **playlist:** Playlist view toggle switch ([034d6e9](https://github.com/germainlefebvre4/stalkerr/commit/034d6e9352ecab6c6962e178c2a7467400b59643))
* **playlist:** Remote file size backfill throughput ([31e14b6](https://github.com/germainlefebvre4/stalkerr/commit/31e14b606a0625a53d19603f51140fedd62ffc44))
* **playlist:** Remove playlist drawer hash ([e0ccb84](https://github.com/germainlefebvre4/stalkerr/commit/e0ccb84f0b84bee3141821976fec703e5d8eaf89))
* **process:** Fix reconcile path trailing slash ([eb3d251](https://github.com/germainlefebvre4/stalkerr/commit/eb3d251114b5e2cdd50d35be5fdc73f104b2e9e3))
* **processor:** Clean title before calling tmdb ([938f1b0](https://github.com/germainlefebvre4/stalkerr/commit/938f1b046b1c0fc608609d4d09e0b348aefd0a55))
* **processor:** Clean title before calling tmdb ([790acc3](https://github.com/germainlefebvre4/stalkerr/commit/790acc368d11449f07b3c1c556225c9b015c70af))
* **process:** Override candidate search ([3fabcd4](https://github.com/germainlefebvre4/stalkerr/commit/3fabcd4923ae7da1c85cb6e519197f622dc0bae8))
* **process:** Override candidate search ([6cd2516](https://github.com/germainlefebvre4/stalkerr/commit/6cd251639172d81435b81334607e1c30986a9e01))
* **radarr/sonarr:** Paginate missing episodes endpoint response ([4c60f71](https://github.com/germainlefebvre4/stalkerr/commit/4c60f71d998c65a6c04296383541d7b09e5944af))
* **radarr/sonarr:** Remove limit for listing and processing missing episodes ([805f26a](https://github.com/germainlefebvre4/stalkerr/commit/805f26afee0b732e199cf46cd391617316a3b398))
* Remove remote file size backfill ([219fffd](https://github.com/germainlefebvre4/stalkerr/commit/219fffdc87529d4a77ffe09716b159334a4ae745))
* **sonarr:** Sort items by videoId, serieNumber, episodeNumber ([f8cda3a](https://github.com/germainlefebvre4/stalkerr/commit/f8cda3a055a54c77c4924b7fb55c60d29c6931c3))
* Tvshow rename parent folder ([05f369e](https://github.com/germainlefebvre4/stalkerr/commit/05f369e7040342e2c7564dbb2eaada4bb2b374f3))
