<template>
  <!-- Android app only (router): course updates and optional sign-in (config/appSync.ts). -->
  <v-container class="app-sync" style="max-width: 560px">
    <h1 class="text-h5 mb-4">Course updates</h1>

    <v-card variant="outlined" class="mb-4">
      <v-card-text>
        <v-switch
          :model-value="updatesOn"
          color="primary"
          hide-details
          inset
          :label="updatesOn ? 'On' : 'Off'"
          @update:model-value="toggle"
        />
        <p v-if="updatesOn" class="mt-2">
          The app gets the latest course and teaching improvements from
          {{ serverHost }}. Sign in to keep progress across devices and to help
          tune the course.
        </p>
        <p v-else class="mt-2">
          Works fully offline: the course is the one this version of the app came
          with, and nothing is sent anywhere. Progress stays on this device.
        </p>
      </v-card-text>
    </v-card>

    <v-card v-if="updatesOn" variant="outlined" class="mb-4">
      <v-card-title class="text-subtitle-1">Account</v-card-title>
      <v-card-text>
        <template v-if="signedIn">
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
          <v-btn class="mt-3" color="primary" prepend-icon="mdi-login" to="/login?redirect=/sync">
            Sign in
          </v-btn>
        </template>
      </v-card-text>
    </v-card>

    <p v-if="updatesOn" class="text-caption text-medium-emphasis">
      Course copy on this device: {{ replicaReady ? "ready" : "not yet (fetched in the background while you study)" }}.
    </p>

    <v-btn class="mt-4" variant="text" prepend-icon="mdi-arrow-left" to="/study">Back to study</v-btn>
  </v-container>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAuthStore } from "@vue-skuilder/common-ui";
import { getDataLayer } from "@vue-skuilder/db";
import ENV from "../ENVIRONMENT_VARS";
import { appCourseUpdatesOn, setAppCourseUpdates } from "../config/appSync";
import { hasCourseReplica } from "../services/courseSync";

const authStore = useAuthStore();
const updatesOn = appCourseUpdatesOn();
const serverHost = ENV.COUCHDB_SERVER_URL.split("/")[0];
const signedIn = ref(false);
const username = ref("");
const busy = ref(false);
const replicaReady = ref(hasCourseReplica());

function readUser() {
  try {
    const user = getDataLayer().getUserDB();
    signedIn.value = user.isLoggedIn();
    username.value = user.getUsername();
  } catch (e) {
    console.warn("[AppSync] could not read the user", e);
  }
}

function toggle(on: boolean | null) {
  setAppCourseUpdates(!!on);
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
