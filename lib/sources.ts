// What the dashboard and the commands both say about each connection.
export const sourceIds = ["whoop", "garmin", "coros", "apple", "oura"] as const;
export type SourceId = (typeof sourceIds)[number];
export const isSource = (v: unknown): v is SourceId => sourceIds.includes(v as SourceId);

type Info = { name: string; via: string; gives: string; reconnect: "browser" | "key" | "folder"; fix: string };

export const sources: Record<SourceId, Info> = {
  whoop: { name: "WHOOP", via: "Official API, your own developer app", gives: "Sleep, HRV, resting heart rate, workouts. No GPS.", reconnect: "browser", fix: "Press Reconnect and choose Allow on WHOOP’s page." },
  garmin: { name: "Garmin", via: "Official personal API key", gives: "Sleep, HRV, resting heart rate, steps, workouts, routes.", reconnect: "key", fix: "Make a new key on Garmin’s page, copy it, then press Use copied key." },
  coros: { name: "COROS", via: "Official COROS connection", gives: "Sleep, HRV, resting heart rate, steps, workouts, routes.", reconnect: "browser", fix: "Press Reconnect and choose Allow on COROS’s page." },
  apple: { name: "Apple Watch", via: "Apple Health, through Health Auto Export", gives: "Sleep, HRV, resting heart rate, steps, workouts, routes.", reconnect: "folder", fix: "Unlock the iPhone and open Health Auto Export, then press Sync now." },
  oura: { name: "Oura Ring", via: "Apple Health, through Health Auto Export", gives: "Sleep, steps, overnight low. No HRV or resting heart rate.", reconnect: "folder", fix: "Unlock the iPhone and open the Oura app, then press Sync now." },
};

export const GARMIN_KEY_PAGE = "https://connect.garmin.com/app/settings/personalApiToken";
