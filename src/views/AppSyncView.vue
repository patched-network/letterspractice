<template>
  <!-- Android app only (router): course updates and optional sign-in (config/appSync.ts). -->
  <v-container class="app-sync" style="max-width: 560px">
    <h1 class="text-h5 mb-4">Course updates</h1>

    <!-- Both settings side by side, so the choice reads as a choice: tap one
         to switch (after a confirm: the app restarts on that data layer). -->
    <div class="sync-options mb-4" role="radiogroup" aria-label="Course updates">
      <v-card
        v-for="opt in options"
        :key="opt.value"
        :variant="opt.value === updatesOn ? 'tonal' : 'outlined'"
        :color="opt.value === updatesOn ? 'primary' : undefined"
        role="radio"
        :aria-checked="opt.value === updatesOn"
        class="sync-option"
        @click="choose(opt.value)"
      >
        <v-card-title class="d-flex align-center ga-2 text-subtitle-1">
          <v-icon>{{ opt.icon }}</v-icon>
          {{ opt.title }}
          <v-spacer />
          <v-icon v-if="opt.value === updatesOn" size="small">mdi-check-circle</v-icon>
        </v-card-title>
        <v-card-text class="text-body-2">{{ opt.copy }}</v-card-text>
      </v-card>
    </div>

    <!-- Always shown, so the account option is visible from the offline
         default; usable only with course updates on. -->
    <v-card variant="outlined" class="mb-4" :disabled="!updatesOn">
      <v-card-title class="text-subtitle-1">Account</v-card-title>
      <v-card-text>
        <template v-if="!updatesOn">
          <p>
            Turn on course updates to sign in with an account from {{ serverHost }}.
            Accounts are created on the website.
          </p>
          <v-btn class="mt-3" color="primary" prepend-icon="mdi-login" disabled>Sign in</v-btn>
        </template>
        <template v-else-if="signedIn">
          <p>Signed in as <strong>{{ username }}</strong>.</p>
          <v-btn class="mt-3" variant="tonal" prepend-icon="mdi-logout" :loading="busy" @click="signOut">
            Sign out
          </v-btn>
        </template>
        <template v-else>
          <p>
            Not signed in: progress is kept on this device only. Have an account
            from {{ serverHost }}? Sign in to use it here.
          </p>
          <div class="d-flex flex-wrap ga-2 mt-3">
            <v-btn color="primary" prepend-icon="mdi-login" to="/login?redirect=/sync">Sign in</v-btn>
            <v-btn variant="text" append-icon="mdi-open-in-new" :href="APP_SIGNUP_URL" target="_blank" rel="noopener">
              Create an account
            </v-btn>
          </div>
        </template>
      </v-card-text>
    </v-card>

    <!-- The course copy (services/courseSync.ts): its stage, and while it
         downloads, how far (fw getCourseSyncStatus; absent in fw 0.3.12 and earlier,
         when only ready / not yet shows). -->
    <div v-if="updatesOn" class="text-caption text-medium-emphasis">
      <template v-if="copy.state === 'syncing'">
        <p>
          Downloading the course to this device…
          <template v-if="copy.docsTotal">{{ copyPercent }}%</template>
          <template v-else-if="copy.docsWritten">{{ copy.docsWritten.toLocaleString() }} items</template>
        </p>
        <v-progress-linear
          class="mt-1"
          color="primary"
          rounded
          :model-value="copyPercent"
          :indeterminate="!copy.docsTotal"
        />
      </template>
      <template v-else-if="copy.state === 'warming-views' || copy.state === 'checking-config' || copy.state === 'seeding'">
        <p>Preparing the course on this device…</p>
        <v-progress-linear class="mt-1" color="primary" rounded indeterminate />
      </template>
      <p v-else-if="copy.state === 'error'">Course download failed: it's retried on the next start.</p>
      <p v-else>
        Course copy on this device:
        {{ copy.state === "ready" || replicaReady ? "ready" : "not yet (fetched in the background while you study)" }}.
      </p>
    </div>

    <v-btn class="mt-4" variant="text" prepend-icon="mdi-arrow-left" to="/study">Back to study</v-btn>

    <!-- A switch restarts the app on the other data layer (config/appSync.ts),
         so it takes a confirm: a centred dialog, all of it on screen on a small
         phone, saying what changes before anything happens. -->
    <v-dialog :model-value="confirming !== null" max-width="400" @update:model-value="(v: boolean) => !v && cancel()">
      <v-card v-if="confirming !== null">
        <v-card-title class="text-h6 text-wrap">
          {{ confirming ? "Turn on course updates?" : "Turn off course updates?" }}
        </v-card-title>
        <v-card-text class="text-body-2">
          <template v-if="confirming">
            <p>The app will restart and fetch the latest course from {{ serverHost }}.</p>
            <p v-if="offline" class="mt-2">
              No connection right now: you can keep studying, and updates arrive when you're back online.
            </p>
          </template>
          <p v-else>The app will restart on the course built into it. Nothing will be sent anywhere.</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" :disabled="restarting" @click="cancel">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="restarting" @click="restart">Restart</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- After the restart: the switch is done, and to what. -->
    <v-snackbar v-model="switchedNote" :timeout="3500" location="top">
      {{ updatesOn ? "Course updates are on." : "Course updates are off: on-device only." }}
    </v-snackbar>
  </v-container>
</template>

<style scoped>
.sync-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.sync-option {
  cursor: pointer;
}
</style>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useAuthStore } from "@vue-skuilder/common-ui";
import { getDataLayer } from "@vue-skuilder/db";
import ENV from "../ENVIRONMENT_VARS";
import { APP_SIGNUP_URL, appCourseUpdatesOn, setAppCourseUpdates } from "../config/appSync";
import { hasCourseReplica } from "../services/courseSync";

const authStore = useAuthStore();
const updatesOn = appCourseUpdatesOn();
const serverHost = ENV.COUCHDB_SERVER_URL.split("/")[0];
const signedIn = ref(false);
const username = ref("");
const busy = ref(false);
const replicaReady = ref(hasCourseReplica());

/** The course copy's sync status, polled while this screen is up. */
type CopyStatus = { state: string; docsWritten?: number; docsTotal?: number };
const copy = ref<CopyStatus>({ state: "unknown" });
const copyPercent = computed(() =>
  copy.value.docsTotal ? Math.min(100, Math.round((100 * (copy.value.docsWritten ?? 0)) / copy.value.docsTotal)) : 0,
);
let copyTimer: ReturnType<typeof setInterval> | undefined;
function readCopyStatus() {
  try {
    // fw after 0.3.12; feature-detected so older builds keep the ready/not-yet line.
    const dl = getDataLayer() as { getCourseSyncStatus?: (id: string) => CopyStatus };
    if (dl.getCourseSyncStatus) copy.value = dl.getCourseSyncStatus(ENV.STATIC_COURSE_ID);
  } catch {
    // No data layer: leave it.
  }
  if (copy.value.state === "ready") replicaReady.value = true;
}
/** The setting a tapped card asks for, while its confirm shows. */
const confirming = ref<boolean | null>(null);
const restarting = ref(false);
const offline = ref(false);
/** Set across the restart, so the next launch can say the switch happened. */
const SWITCHED_KEY = "lp.app.courseUpdates.switched";
const switchedNote = ref(false);

const options = [
  {
    value: false,
    title: "Off",
    icon: "mdi-cloud-off-outline",
    copy:
      "Fully on-device: a snapshot of the course is built into the app, and progress is stored on this device only. Nothing is sent anywhere.",
  },
  {
    value: true,
    title: "On",
    icon: "mdi-cloud-sync-outline",
    copy: `The latest course and teaching improvements from ${serverHost}. Sign in to sync progress across devices and help tune the course.`,
  },
];

function readUser() {
  try {
    const user = getDataLayer().getUserDB();
    signedIn.value = user.isLoggedIn();
    username.value = user.getUsername();
  } catch (e) {
    console.warn("[AppSync] could not read the user", e);
  }
}

function choose(on: boolean) {
  if (on === updatesOn || restarting.value) return;
  offline.value = !navigator.onLine;
  confirming.value = on;
}

function cancel() {
  if (!restarting.value) confirming.value = null;
}

function restart() {
  if (confirming.value === null) return;
  restarting.value = true;
  try {
    sessionStorage.setItem(SWITCHED_KEY, "1");
  } catch {
    // No storage: no note after the restart.
  }
  setAppCourseUpdates(confirming.value);
}

function noteSwitch() {
  try {
    if (sessionStorage.getItem(SWITCHED_KEY)) {
      sessionStorage.removeItem(SWITCHED_KEY);
      switchedNote.value = true;
    }
  } catch {
    // No storage.
  }
}

async function signOut() {
  busy.value = true;
  try {
    await getDataLayer().getUserDB().logout();
    authStore.loginAndRegistration.loggedIn = false;
    // A fresh start on the guest, like the web's logout.
    window.location.replace("/sync");
  } catch (e) {
    console.error("[AppSync] sign-out failed", e);
    busy.value = false;
  }
}

onMounted(() => {
  readUser();
  noteSwitch();
  if (updatesOn) {
    readCopyStatus();
    copyTimer = setInterval(readCopyStatus, 500);
  }
});
onUnmounted(() => clearInterval(copyTimer));
</script>
