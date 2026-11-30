// App entry. The notification task must be defined before anything else, at module scope of a file the
// bundle always runs: when Android starts the app only to handle a reminder button (no UI), Expo Router
// never loads `app/_layout.tsx`, so a task defined there did not exist ("No task registered").
import './src/app/bootstrap/notificationTask';
// Expo Router's entry always goes last.
import 'expo-router/entry';
