/**
 * The Vuetify components no part of the landing page renders: registered
 * globally on first need, not at boot (vuetifyDeferred.ts). The ones it does
 * render are registered in main.ts.
 *
 * Moving a component between the two lists: a component used anywhere in the
 * landing page's tree (App.vue, CourseHeader and what it renders, the landing
 * page and its sections, including the question views the walkthrough embeds,
 * and the framework's SnackbarService) must be in main.ts's list; it would
 * otherwise render as an unknown element there. Or, in a section the landing
 * page loads on scroll, that section can import it itself and it can stay here
 * (EmailSignupForm.vue). Everything else belongs here.
 */
import {
  VAlert, VAlertTitle, VAppBarNavIcon, VAutocomplete, VBadge, VBanner, VBreadcrumbs,
  VBtnGroup, VBtnToggle, VCardActions, VCardSubtitle, VCardTitle, VCheckbox,
  VChip, VChipGroup, VCode, VDataTable, VDialog, VExpandTransition, VFadeTransition,
  VExpansionPanel, VExpansionPanelText, VExpansionPanelTitle, VExpansionPanels,
  VFooter, VForm, VListItemSubtitle, VNavigationDrawer, VProgressCircular,
  VProgressLinear, VRadio, VRadioGroup, VSelect, VSlider, VSpeedDial, VSwitch,
  VTab, VTable, VTabs, VTextField, VTextarea, VTimeline, VTimelineItem, VToolbar,
  VToolbarItems, VTooltip, VWindow, VWindowItem,
} from "vuetify/components";

export const deferredComponents = {
  VAlert, VAlertTitle, VAppBarNavIcon, VAutocomplete, VBadge, VBanner, VBreadcrumbs,
  VBtnGroup, VBtnToggle, VCardActions, VCardSubtitle, VCardTitle, VCheckbox,
  VChip, VChipGroup, VCode, VDataTable, VDialog, VExpandTransition, VFadeTransition,
  VExpansionPanel, VExpansionPanelText, VExpansionPanelTitle, VExpansionPanels,
  VFooter, VForm, VListItemSubtitle, VNavigationDrawer, VProgressCircular,
  VProgressLinear, VRadio, VRadioGroup, VSelect, VSlider, VSpeedDial, VSwitch,
  VTab, VTable, VTabs, VTextField, VTextarea, VTimeline, VTimelineItem, VToolbar,
  VToolbarItems, VTooltip, VWindow, VWindowItem,
};
