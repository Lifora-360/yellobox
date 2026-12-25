# Skills for working on YelloBox

Instruction files that Claude Code loads by itself when a task matches. They are not part of the apps.

| Skill | Use | Source |
| --- | --- | --- |
| `expo-upgrade`, `expo-dev-client`, `expo-router`, `eas-app-stores` | Expo upgrades, test builds, navigation, store release | [expo/skills](https://github.com/expo/skills) at `759923e` |
| `supabase`, `supabase-postgres-best-practices` | Database, login, access rules | [supabase/agent-skills](https://github.com/supabase/agent-skills) at `c9be0e9` |
| `vercel-react-native-skills` | App speed and React Native patterns | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) at `18e8440` |
| `animate-expo` | App animation, gestures, haptics | [emilkowalski/skills](https://github.com/emilkowalski/skills) at `82d613b` |

The skill files are unmodified copies, all MIT licensed. To update one, copy its folder again from the source and review the diff.

## Where this project differs

These rules win over anything a skill says:

- The Supabase project is live. Do not run schema changes on it to try things out, even though the `supabase` skill suggests it. Write a migration in `supabase/migrations`, run `npm run test:db`, and get the owner's approval before it is applied.
- Android builds come from `.github/workflows/android-test-builds.yml`, not EAS. EAS cloud builds can cost money, so ask first.
- Keep the YelloBox look in `packages/ui`. Do not swap in stock native controls because a skill prefers them.
