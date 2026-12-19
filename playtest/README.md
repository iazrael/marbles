# Gameplay playtests

The production game is unchanged. These frozen phone builds are published only under /playtest/.
Each branch is independently buildable and uses a separate save namespace or no persistent saves.

| Slot | Source ref | Commit | Build |
|---|---|---|---|
| a | `playtest/slot-a` | `1975044ad7093cae149c400cf75ead7e28f3628b` | `node scripts/build.mjs` |
| b | `playtest/slot-b` | `ab148ed28a5738acd66563dc6046ff7da870c98c` | `node scripts/build.mjs` |
| c | `playtest/slot-c` | `ee51b286a2c23539d42e84f24f431bc9c18c47fc` | `node scripts/build.mjs` |
| d | `playtest/slot-d` | `f592734134a466f0613dd9a64ec10e0362115d15` | `node scripts/build-twins.mjs` |
| e | `playtest/slot-e` | `b6329182f813ba17642ac94755b84e46fa146b77` | `node scripts/build.mjs` |
| f | `playtest/slot-f` | `429c7211edcbec3bf7649ce421c52bfe0ab68fcd` | `node scripts/build.mjs` |
| g | `playtest/slot-g` | `614cecf574cfbc1307b057588cd7c94272fc0ae7` | `FLOWER_ROUTES=1 node scripts/build.mjs` |
| h | `playtest/slot-h` | `0d8fef99f6b72d8c513a3dcddf0b3e97af5e70a3` | `THREE_BALL_MATCH=1 node scripts/build.mjs` |
