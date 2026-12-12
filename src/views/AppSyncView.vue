<template>
  <!-- Android app only (router): course updates and optional sign-in (config/appSync.ts). -->
  <v-container class="app-sync" style="max-width: 560px">
    <h1 class="text-h5 mb-4">Course updates</h1>

    <!-- Both settings side by side, so the choice reads as a choice: tap one
         to switch (the app restarts on that data layer). -->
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

    <p v-if="updatesOn" class="text-caption text-medium-emphasis">
      Course copy on this device: {{ replicaReady ? "ready" : "not yet (fetched in the background while you study)" }}.
    </p>

    <v-btn class="mt-4" variant="text" prepend-icon="mdi-arrow-left" to="/study">Back to study</v-btn>

    <!-- The switch restarts the app on the other data layer (config/appSync.ts):
         say so first, so the reload reads as intended. -->
    <v-overlay :model-value="switchingTo !== null" persistent class="align-center justify-center">
      <v-card class="pa-6 text-center" min-width="260">
        <v-progress-circular indeterminate color="primary" class="mb-4" />
        <div class="text-body-1">
          {{ switchingTo ? "Switching to course updates…" : "Switching to on-device only…" }}
        </div>
      </v-card>
    </v-overlay>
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
import { onMounted, ref } from "vue";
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
/** The setting being switched to, while the restart notice shows. */
const switchingTo = ref<boolean | null>(null);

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
  if (on === updatesOn || switchingTo.value !== null) return;
  switchingTo.value = on;
  // Long enough to read; the reload itself takes a moment more.
  setTimeout(() => setAppCourseUpdates(on), 900);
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

onMounted(readUser);
</script>
