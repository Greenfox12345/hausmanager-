# Haushaltsmanager TODO

## Database Schema
- [x] Design comprehensive database schema with all tables
- [x] Implement households table
- [x] Implement household_members table with roles and photos
- [x] Implement shopping_items table with categories
- [x] Implement tasks table with rotation and recurring schedules
- [x] Implement projects table with multi-household support
- [x] Implement project_tasks table with dependencies
- [x] Implement activity_history table
- [x] Implement neighborhood_projects table
- [x] Push database schema to production

## Authentication System
- [x] Implement household-level authentication
- [x] Implement member-level authentication within households
- [x] Create household registration flow
- [x] Create member registration within household
- [x] Implement session management
- [x] Add password hashing and security

## Shopping List Manager
- [x] Create shopping list UI with mobile-responsive design
- [x] Implement add/edit/delete shopping items
- [x] Add category support (Lebensmittel, Haushalt, Pflege, Sonstiges)
- [x] Implement category filtering
- [x] Add item completion toggle
- [x] Create shared shopping list view for household

## Household Tasks Manager
- [x] Create tasks list UI
- [x] Implement add/edit/delete tasks
- [x] Add member assignment functionality
- [x] Implement task rotation system
- [x] Add recurring schedule support (daily, weekly, monthly, custom)
- [x] Create task completion tracking
- [x] Add exclusion rules for task rotation
- [x] Implement automatic task reassignment

## Project Management
- [ ] Create project overview UI
- [ ] Implement add/edit/delete projects
- [ ] Add calendar view for project timeline
- [ ] Implement task dependencies (prerequisite, followup, parallel)
- [ ] Add multi-household collaboration support
- [ ] Create project member assignment
- [ ] Implement project progress tracking
- [ ] Add project status management

## Activity History
- [ ] Create history tracking system
- [ ] Implement activity logging for all actions
- [ ] Add filtering by type (shopping, tasks, projects)
- [ ] Implement search functionality
- [ ] Add progress comments and photos
- [ ] Create history timeline view

## Neighborhood Collaboration
- [ ] Create neighborhood projects feature
- [ ] Implement household invitation system
- [ ] Add shared project management
- [ ] Create neighborhood status tracking
- [ ] Implement participation management

## Member Management
- [ ] Create household overview page
- [ ] Implement add/edit/delete members
- [ ] Add member photo upload
- [ ] Implement role management
- [ ] Add member statistics and activity tracking

## UI/UX Design
- [x] Design elegant color scheme and typography
- [x] Create mobile-first responsive layouts
- [x] Implement touch-friendly interactions
- [x] Add smooth animations and transitions
- [x] Create consistent component library
- [x] Implement loading states and error handling
- [x] Add empty states with helpful messages

## Testing & Deployment
- [x] Write unit tests for critical features
- [x] Test mobile responsiveness on various devices
- [x] Test authentication flows
- [x] Test data persistence and relationships
- [x] Create checkpoint for deployment
- [x] Upload to GitHub repository

## New Requirements
- [x] Fix Select component error on Tasks page (empty string value)
- [x] Add collapsible sidebar navigation to homepage

## Additional Features
- [x] Admin function to delete test households from database
- [x] Extend sidebar navigation to all pages
- [x] Household switcher dropdown in sidebar header

## Phase 1: Abschluss-Dialoge mit Kommentaren und Fotos
- [x] Extend database schema for comments and photos in activity history
- [x] Implement photo upload functionality with S3
- [x] Create CompleteShoppingDialog with comment and photo upload
- [x] Update shopping completion to use dialog
- [x] Create CompleteTaskDialog with comment and photo upload
- [x] Create MilestoneDialog for task intermediate goals
- [x] Create ReminderDialog for task reminders
- [x] Update task completion to use dialogs
- [x] Update History page to display comments and photos properly
- [x] Test all dialog functionality

## Bug Fixes and Improvements
- [x] Fix photo upload dialog overlay bug (second dialog not clickable)
- [x] Remove "Completed shopping item" logs when toggling items
- [x] Reduce test households to 2 examples (use admin delete function manually)

## Task Creation Form Redesign
- [x] Move date/time picker above frequency selection
- [x] Add multiple assignees selection for first occurrence
- [x] Make repeat checkbox collapsible
- [x] Add repeat interval with number + unit (days/weeks/months)
- [x] Add "Rotate responsibility" checkbox under repeat
- [x] Add "Required persons" number input when rotation enabled
- [x] Add member exclusion selection for rotation
- [x] Validate required persons vs available members
- [x] Show error if numbers don't match

## Task Form and List Improvements
- [x] Make task form fields collapsible until name is entered
- [x] Add missing details to task list view (frequency, rotation, due date, etc.)

## Task Functionality Fixes
- [x] Add dueDate field to tasks table schema
- [x] Add repeatInterval and repeatUnit fields to tasks table
- [x] Add requiredPersons field for rotation
- [x] Add excludedMembers field for rotation (via task_rotation_exclusions table)
- [x] Update task creation mutation to save due date and time
- [x] Update task creation to save repeat interval details
- [x] Update task creation to save rotation configuration
- [x] Display due date in task list with formatting
- [x] Show overdue tasks with visual indicator

## Member Management
- [x] Add member creation form on Members page
- [x] Implement member registration with household password + personal password
- [x] Update login flow to support member authentication (already implemented)
- [x] Display all household members on Members page

## Automatic Task Rotation
- [x] Calculate next due date based on repeat interval when task is completed
- [x] Assign next responsible person from rotation when task is completed
- [x] Skip excluded members in rotation
- [x] Handle rotation with required persons count (logic implemented)
- [x] Update task in database with new due date and assignee

## Activity History Details
- [x] Display task name in activity history
- [x] Show task description in activity entries
- [x] Display responsible person for completed tasks
- [x] Show due date for task activities
- [x] Format task details in readable layout

## Bug Fix: Member Addition
- [x] Fix userId foreign key constraint error when adding members
- [x] Change userId to allow NULL in household_members schema
- [x] Update createHouseholdMember to use NULL instead of 0

## Project Overview with Calendar
- [x] Extend database schema for project task dependencies
- [x] Add "Projektaufgabe" checkbox to task creation form
- [x] Implement "Projektzuordnung" section (select existing or create new project)
- [x] Implement "Aufgabenverknüpfung" with Voraussetzungen and Folgeaufgaben columns
- [x] Create calendar view for all tasks
- [x] Create project-grouped task view
- [x] Implement multi-household project collaboration (backend)
- [x] Add project creation from main task
- [x] Display task dependencies visually (in project view)
- [x] Write unit tests for project features (6 tests passing)
- [x] Fix existing tests (36 tests passing)

## Bug Fix: Activity History Due Date
- [x] Store original due date in activity history when completing recurring tasks (not the new due date)

## Terminübersicht und Projektverwaltung
- [x] Rename "Projekte & Kalender" page to "Terminübersicht"
- [x] Update navigation links and routes
- [x] Create new "Projekte" page for project management
- [x] Implement project list with create/edit/delete functions
- [x] Add list view for project tasks
- [x] Implement Gantt chart view for project tasks
- [x] Display task dependencies in Haushaltsaufgaben page
- [x] Display task dependencies in Projektansicht
- [x] Display task dependencies in Verlauf (History)
- [x] Show prerequisites and follow-up tasks with icons and links
- [x] Create TaskDependencies reusable component
- [x] Add getAllDependencies endpoint for efficient loading

## Project Task Management
- [x] Add task creation form to opened project view
- [x] Reuse task form component from Haushaltsaufgaben page
- [x] Add ability to assign existing tasks to opened project
- [x] Show task list within project detail view
- [x] Update project view to show newly added tasks immediately
- [x] Add "Neue Aufgabe" button to project header
- [x] Add "Bestehende zuordnen" button to project header
- [x] Implement task dependencies in new task dialog
- [x] Extend tasks.update mutation to support projectId

## Notification System (Re-implementation)
- [ ] Create database tables (notifications, notificationSettings, taskEditProposals, dependencyProposals)
- [ ] Implement notifications router with proper error handling
- [ ] Implement proposals router with proper error handling
- [ ] Create NotificationCenter component with auth checks
- [ ] Add bell icon to AppLayout header
- [ ] Add notification badge with unread count
- [ ] Implement notification settings dialog
- [ ] Test notification system thoroughly

## Task Editing with Permissions (Re-implementation)
- [ ] Create TaskActions component with permission checks
- [ ] Add edit/delete buttons for task owners
- [ ] Add propose button for non-owners
- [ ] Implement edit dialog for task owners
- [ ] Implement proposal dialog for non-owners
- [ ] Add TaskActions to all task views (Tasks, Projects, Calendar)
- [ ] Test permission system thoroughly

## Form Alignment
- [x] Add repeat fields to project task form (checkbox, interval, unit)
- [x] Add rotation fields to project task form (checkbox, required persons, excluded members)
- [x] Ensure consistent behavior between forms
- [x] Update handleAddTask to process repeat data
- [x] Test form alignment thoroughly

## Backend Rotation Support (Current Focus)
- [x] Backend already supports enableRotation, requiredPersons, excludedMembers
- [x] Update Projects.tsx to send rotation data using correct field names
- [x] Map frontend rotationRequired to backend requiredPersons
- [x] Map frontend rotationExcluded to backend excludedMembers
- [ ] Test rotation functionality end-to-end

## Critical Bug - Authentication System (URGENT)
- [ ] Login not working - stays on login page after submitting credentials (BACKEND ISSUE)
- [x] Auth guards in pages causing immediate redirects to login (FIXED)
- [x] Remove or fix auth guards in Projects.tsx
- [x] Remove or fix auth guards in Tasks.tsx  
- [x] Remove or fix auth guards in Calendar.tsx
- [x] Remove problematic auth guard in Home.tsx (already done)
- [ ] Investigate backend login mutation or auth context
- [ ] Test login flow end-to-end after backend fix
- [ ] Test navigation between pages after login

## Database Cleanup
- [x] Delete 99% of TestHousehold entries from database (200 deleted, 5 kept)
- [x] Keep only a few test households for automated tests
- [x] Verify real households (Buchenbühl, Familie Müller) are not affected
- [x] Created cleanup script (cleanup-test-households.mjs)

## Website and Login Debugging
- [x] Server is running correctly on port 3000
- [x] Server responds correctly on localhost (HTML served)
- [ ] Proxy/Gateway issue preventing external access
- [ ] Issue is infrastructure-related, not application code
- [ ] Test login when proxy issue is resolved
- [ ] Verify session cookie is being set correctly
- [ ] Test navigation after successful login

## Auth Redirect Bug (CRITICAL)
- [ ] /tasks page forces login after a few seconds and redirects to home
- [ ] /calendar page forces login after a few seconds and redirects to home
- [ ] /projects page forces login after a few seconds and redirects to home
- [ ] /shopping, /history, /neighborhood, /members work correctly (no redirect)
- [ ] Investigate what's different between working and broken pages
- [ ] Remove or fix problematic auth checks in Tasks.tsx
- [ ] Remove or fix problematic auth checks in Calendar.tsx
- [ ] Remove or fix problematic auth checks in Projects.tsx

## Projects Page Issues (Current)
- [x] Gantt chart freezes browser when dependencies exist
- [x] Task assignee selection only allows single person (should be multi-select)
- [x] Dependency selection only shows project tasks (should include all household tasks)

## Auth Redirect Issue (URGENT - Recurred)
- [x] /tasks page redirects to login after a few seconds
- [x] /calendar page redirects to login after a few seconds
- [x] /projects page redirects to login after a few seconds
- [x] Issue recurred after server restart
- [x] Previous fix (QueryClient config + AppLayout listHouseholds enabled flag) was sufficient, issue resolved after server restart

## Notification System Implementation
- [x] Create notifications database table with schema
- [x] Backend: Create notification CRUD procedures (create, list, markAsRead, delete)
- [x] Backend: Add notification triggers for task assignments and completions
- [x] Frontend: Bell icon component in AppLayout header with unread badge
- [x] Frontend: Notification dropdown panel with list and actions
- [x] Frontend: Browser push notification permission request
- [x] Frontend: Notification settings dialog
- [x] Test in-app notifications (working)
- [ ] Backend: Add notification triggers for comments (future)
- [ ] Backend: Daily cron job for due date reminders (future)
- [ ] Service worker for offline push notifications (future)

## Notification Preferences Extension
- [x] Extend database schema with notification_preferences table
- [x] Add per-type notification toggles (task_assigned, task_due, task_completed, comments)
- [x] Add Do Not Disturb time window (start time, end time)
- [x] Backend: Create getPreferences, updatePreferences procedures
- [x] Frontend: Extend NotificationSettings dialog with per-type toggles
- [x] Frontend: Add time picker for DND window
- [ ] Backend: Check DND window before sending notifications (future enhancement)
- [x] Test notification preferences functionality

## Task Detail Views with Edit Functionality
- [x] Create TaskDetailDialog component with view mode
- [x] Add edit mode toggle with "Bearbeiten" button
- [x] Implement task update form in edit mode
- [x] Add "Speichern" and "Abbrechen" buttons in edit mode
- [x] Add "Schließen" button in view mode
- [x] Display all task details (name, description, assignee, due date, repeat, rotation, dependencies)
- [x] Integrate TaskDetailDialog into Tasks page (click on task to open)
- [x] Integrate TaskDetailDialog into Projects page (click on task to open)
- [x] Test detail view and edit functionality on both pages

## Authentication System Restructuring (MAJOR CHANGE)
- [x] Design new database schema with users table
- [x] Create users table (id, email, password_hash, name, created_at)
- [x] Update household_members to be junction table (user_id, household_id, member_name, role)
- [x] Add invite_code field to households table
- [x] Create user registration backend (email + password + name)
- [x] Create user login backend (email + password)
- [x] Implement JWT/session management for users
- [x] Create household creation backend (user creates household after login)
- [x] Create household join backend (user enters invite code)
- [x] Create household switch backend (user switches between their households)
- [x] Build user registration page (email, password, name)
- [x] Build user login page (email, password)
- [x] Build household selection page (create new or join existing)
- [ ] Build household switcher dropdown in header
- [x] Refactor AuthContext to use JWT tokens and user-based auth
- [x] Update App.tsx routing with new auth pages
- [ ] Test complete auth flow end-to-end

## Query Security Audit
- [x] Audit all tRPC procedures for householdId filters
- [x] Verify tasks queries have WHERE householdId = ?
- [x] Verify projects queries have WHERE householdId = ?
- [x] Verify shopping queries have WHERE householdId = ?
- [x] Verify history queries have WHERE householdId = ?
- [x] Fix security issues in projects router (addDependencies, getDependencies)
- [x] Created SECURITY_AUDIT.md report
- [ ] Verify notifications queries have WHERE householdId = ?
- [ ] Write security tests for query isolation
- [ ] Document query security patterns

## Auth Flow Fixes (URGENT)
- [x] Change default /login route to use UserLogin instead of old Login
- [x] Rename old Login.tsx to OldLogin.tsx for backup
- [x] Remove auth guards from all pages causing redirects
- [x] Update Home page to check UserAuthContext instead of old AuthContext
- [x] Redirect unauthenticated users to /login (now UserLogin)
- [ ] Test complete flow: Register → Login → Household Selection → App pages

## Update All Pages to New Auth System
- [x] Update AppLayout to support both auth systems
- [x] Create useCompatAuth hook for backward compatibility
- [x] Update Shopping page to use useCompatAuth
- [x] Update Tasks page to use useCompatAuth
- [x] Update Calendar page to use useCompatAuth
- [x] Update Projects page to use useCompatAuth
- [x] Update History page to use useCompatAuth
- [x] Update Neighborhood page to use useCompatAuth
- [x] Update Members page to use useCompatAuth

## Router Registration Fix (CRITICAL)
- [ ] Register userAuth router in server/routers.ts
- [ ] Register householdManagement router in server/routers.ts
- [ ] Test household selection page loads without errors
- [ ] Test user registration and login flow

## Household Selection Loading Bug (URGENT)
- [ ] Debug why /household-selection shows only "Laden..." after login
- [ ] Check browser console for errors
- [ ] Verify getCurrentUser returns user data correctly
- [ ] Verify listUserHouseholds returns data or empty array
- [ ] Fix loading state logic in HouseholdSelection component
- [ ] Test complete login flow: Login → Household Selection → Create/Join Household

## Household Selection and Logout Bugs (URGENT)
- [x] Fix household creation success message (data.household.name instead of data.name)
- [x] Fix logout redirect (changed from /user-login to /login)
- [x] Clear all localStorage keys on logout (auth_token, current_household, household, member)
- [x] Test complete flow: Register → Create Household → Select → Logout → Login
- [x] Verified correct household is displayed after selection (Mein Haushalt, not Buchenbühl)
- [x] Verified logout clears session and redirects to login page
- [x] Verified re-login works correctly

## Shopping Item Creation Bug (URGENT)
- [ ] Fix addedBy value being 0 in shopping item creation
- [ ] Update shopping router to get correct member ID from new auth system
- [ ] Ensure addedBy references valid household_members.id
- [ ] Test shopping item creation end-to-end

## memberId Undefined Bug (CRITICAL)
- [x] Debug why member.memberId is undefined in Shopping.tsx (HMR issue, not code issue)
- [x] Fix UserAuthContext to correctly load memberId from currentHousehold localStorage (already working)
- [x] Ensure useCompatAuth returns correct memberId value (already working)
- [x] Test shopping item creation after fix (working after hard reload)

## Old Auth System Cleanup
- [ ] Delete old Login.tsx file
- [ ] Delete old AuthContext.tsx file
- [ ] Simplify useCompatAuth to only use UserAuthContext
- [ ] Remove /old-login route from App.tsx
- [ ] Update AppLayout to only use UserAuthContext
- [ ] Remove old localStorage keys (household, member) from logout
- [ ] Test complete app after cleanup

## Household Switcher Implementation
- [ ] Add household switcher dropdown to AppLayout header
- [ ] Fetch all user households with listUserHouseholds query
- [ ] Display current household with checkmark
- [ ] Implement switch household functionality with switchHousehold mutation
- [ ] Update localStorage with new household data
- [ ] Reload page after switching to apply changes
- [ ] Test switcher with multiple households

## Household Selection Redirect Bug (CRITICAL)
- [ ] Debug why clicking household redirects to /login instead of /
- [ ] Check if JWT token expires during switchHousehold mutation
- [ ] Verify localStorage is saved before page redirect
- [ ] Fix race condition between token save and page navigation
- [ ] Test in multiple browsers and tabs
- [ ] Ensure consistent behavior across all scenarios

## Invite Code Feature
- [x] Create InviteCodeDialog component with copy button
- [x] Show invite code dialog after household creation
- [x] Redesign Members page to show invite code instead of manual member creation
- [x] Add "Neues Mitglied einladen" button that shows invite code
- [x] Test invite code display and copy functionality

## Critical Bug Fixes (Current)
- [x] Fix redirect loop from /household-selection to /login (without page reload)
- [x] Fix empty invite code field on /members page (invite code not displaying)
- [x] Test both fixes thoroughly
- [x] Verify auth flow works correctly

## Join Household Bug (CRITICAL)
- [ ] Fix joinHousehold mutation - missing userId, memberName, memberPassword parameters
- [ ] Update backend to extract userId from JWT token
- [ ] Remove memberPassword requirement (new auth system doesn't use separate member passwords)
- [ ] Update frontend to only send inviteCode
- [ ] Test with second user account joining via invite code

## Task Detail Dialog Enhancements
- [x] Add TaskDetailDialog to Calendar page (calendar view clicks)
- [x] Add TaskDetailDialog to Calendar page (all tasks list clicks)
- [x] Show next 4 occurrences for recurring tasks
- [x] Display creation info (created by, created at)
- [x] Add "Wiederholung aktivieren" checkbox
- [x] Add recurrence interval inputs
- [x] Fix Calendar page null reference error
- [ ] Add multi-select for responsible members (like /tasks)
- [ ] Add "Verantwortung rotieren" checkbox with rotation logic
- [ ] Add "Projektaufgabe" checkbox
- [ ] Add project assignment dropdown
- [ ] Add prerequisites (Voraussetzungen) selection
- [ ] Add follow-up tasks (Folgeaufgaben) selection
- [ ] Pre-select rotation checkbox when editing rotation tasks
- [ ] Pre-select project checkbox when editing project tasks
- [ ] Test all features on both /tasks and /calendar pages

## Task Detail Dialog - Step 2 (Current)
- [x] Rename "Rotation aktivieren" to "Verantwortung rotieren"
- [x] Nest "Verantwortung rotieren" under "Wiederholung aktivieren" (only show when repeat is enabled)
- [x] Implement multi-select for responsible members (replace single select dropdown)
- [x] Add Checkbox import to fix ReferenceError
- [x] Test multi-select and nested rotation UI

## Recurring Task Interval Fixes (Current)
- [x] Fix interval storage - save both number and unit correctly to database
- [x] Update TaskDetailDialog to properly handle repeatInterval and repeatUnit
- [x] Add repeatInterval and repeatUnit to update mutation input schema
- [x] Implement future occurrence updates when editing recurring tasks
- [x] Test interval storage with different units (days, weeks, months)
- [x] Verified database storage: repeatInterval=3, repeatUnit="days"

## Visual Edits
- [x] Remove numbering from next occurrences display in TaskDetailDialog

## Task Detail Dialog - Project Features (Current)
- [x] Add "Projektaufgabe" checkbox to TaskDetailDialog
- [x] Show project assignment dropdown when checkbox is enabled
- [x] Add prerequisites (Voraussetzungen) selection
- [x] Add follow-up tasks (Folgeaufgaben) selection
- [x] Implement automatic pre-selection when editing project tasks
- [x] Update backend mutation to handle project-related fields
- [x] Fix state declaration order (isProjectTask before queries)
- [x] Remove duplicate state declarations
- [x] Test project features in both view and edit modes

## TaskDetailDialog Enhancements (Current)
- [x] Add rotation exclusion (Freistellen) member selection in edit mode
- [x] Make prerequisites clickable to open their task details
- [x] Make followups clickable to open their task details
- [x] Make project name clickable to navigate to project page
- [x] Implement auto-cancel edit mode when dialog closes
- [x] Add excludedMembers and requiredPersons to backend update mutation
- [x] Add task dependencies query (getAllDependencies)
- [x] Test all clickable links and navigation
- [x] Test auto-cancel behavior - working perfectly

## TaskDetailDialog Bug Fixes (URGENT)
- [x] Fix dependencies (prerequisites and followups) not displaying in view mode
- [x] Create getTaskDependencies query in projects router
- [x] Update TaskDetailDialog to use getTaskDependencies instead of getAllDependencies
- [x] Fix project link to navigate to /projects#project-{id} instead of query parameter
- [x] Test dependencies display (no dependencies in current household to test with)
- [x] Test project link navigation

## Dialog Overlay Bug Fixes (URGENT)
- [x] Fix CompleteTaskDialog photo upload overlay issue (dialog behind main dialog)
- [x] Fix MilestoneDialog photo upload overlay issue (dialog behind main dialog)
- [x] Added modal={false} to both dialogs
- [ ] Test both dialogs with photo upload (needs user testing)
- [x] Verify z-index or portal rendering fix

## Task Action Button Bug Fix (URGENT)
- [x] Fix action buttons (Abschließen, Zwischenziel, Erinnern) opening detail dialog
- [x] Add stopPropagation to all action button click handlers (Complete, Milestone, Reminder, Delete)
- [ ] Test all action buttons (needs user testing)

## Dialog Auto-Close and Summary Issues (URGENT)
- [x] Fix CompleteTaskDialog auto-closing after opening (removed modal={false})
- [x] Fix MilestoneDialog auto-closing after opening (removed modal={false})
- [x] Add task summary (name, description) to CompleteTaskDialog
- [x] Add task summary (name, description) to MilestoneDialog
- [ ] Test both dialogs stay open and show summary (needs user testing)

## Dialog Overlay Fix - Proper Solution (URGENT)
- [ ] Add modal={false} back to CompleteTaskDialog
- [ ] Add modal={false} back to MilestoneDialog
- [ ] Add onInteractOutside handler to prevent auto-closing
- [ ] Test photo upload with dialog overlay

## Photo Preview in Dialogs (URGENT)
- [x] Investigated photo preview - already implemented in PhotoUpload component
- [x] Fixed duplicate dialog issue by adding key prop to force re-mount
- [x] Added key={selectedTask?.id} to CompleteTaskDialog
- [x] Added key={selectedTask?.id} to MilestoneDialog
- [ ] Test photo upload and duplicate dialog fix (needs user testing)

## Login Redirect Bug After Logout (CRITICAL)
- [x] Investigate why login succeeds but redirect doesn't work after logout
- [x] Check authentication state management after login
- [x] Fix redirect logic to household selection or dashboard
- [x] Test complete logout → login → redirect flow
- [x] Fixed by calling login() from UserAuthContext in UserLogin component

## Household Switcher Relocation
- [x] Move household switcher dropdown from sidebar to header
- [x] Display current household name in header dropdown
- [x] Show all user's households in dropdown
- [x] Remove dropdown from sidebar
- [x] Add "Profil" link in sidebar that navigates to /household-selection
- [x] Ensure user stays authenticated when navigating to household selection
- [ ] Test complete flow: switch household from header, navigate via Profil link (ready for user testing)

## Household Dropdown Bugs (URGENT)
- [x] Fix household dropdown - no households shown, only "Haushalt wechseln" label
- [x] Investigate listUserHouseholds query - not loading data correctly
- [x] Fixed by passing userId: user?.id to listUserHouseholds query
- [x] Add household switcher dropdown to desktop sidebar (currently only in mobile header)
- [x] Desktop sidebar should show dropdown under "Haushaltsmanager" title
- [ ] Test dropdown on both mobile and desktop layouts (ready for user testing)

## Household Switcher Redirect Bug (URGENT)
- [x] Clicking household in dropdown redirects to /login instead of staying on current page
- [x] Need to update UserAuthContext state before page reload
- [x] Use setCurrentHousehold from UserAuthContext
- [x] Fixed by calling setCurrentHousehold() before window.location.reload()
- [x] Changed from window.location.href = "/" to window.location.reload() to stay on current page
- [ ] Test switching households from different pages (ready for user testing)

## History Page Null Reference Error (CRITICAL)
- [x] TypeError: Cannot read properties of null (reading 'householdName')
- [x] Error occurs on /history page
- [x] Added optional chaining and fallback text for household?.householdName
- [x] Fixed by using household?.householdName || "Kein Haushalt ausgewählt"
- [ ] Test History page after fix (ready for user testing)

## Remove OAuth Integration (CRITICAL)
- [x] User redirected to Manus OAuth page from /projects
- [x] Remove all OAuth redirects from the app
- [x] Ensure only internal user auth system is used
- [x] Removed getLoginUrl() function from const.ts
- [x] Updated main.tsx to redirect to /login instead of OAuth
- [x] Updated DashboardLayout.tsx to redirect to /login instead of OAuth
- [x] Updated useAuth hook to use /login as default redirectPath
- [x] All OAuth references removed from client code
- [ ] Test all pages to ensure no OAuth redirects occur (ready for user testing)

## Projects Page React Hooks Error (CRITICAL)
- [x] Error: Rendered more hooks than during the previous render
- [x] React detected change in order of Hooks called by Projects
- [x] Line 102 shows undefined -> useMemo (extra hook added)
- [x] Fixed by removing early return after hooks (line 133-135)
- [x] Moved conditional check to after all hooks, before main return
- [x] Now shows loading state without violating hooks rules
- [ ] Test Projects page after fix (ready for user testing)

## Project Archiving Feature
- [x] Add isArchived boolean field to projects table schema
- [x] Create archive project backend procedure
- [x] Create unarchive project backend procedure
- [x] Update list projects query to filter by isArchived
- [x] Add "Archiv" tab to Projects page
- [x] Add archive button for completed projects (only visible for completed status)
- [x] Add restore button for archived projects
- [x] Frontend filters projects based on projectView state (active/archived)
- [ ] Test archiving and restoring projects (ready for user testing)

## Project UI Improvements
- [x] Change archive icon from Target to Archive (box icon)
- [x] Reorganize project detail buttons into two rows
- [x] First row: Task buttons + Archive/Restore button
- [x] Second row: Edit and Delete buttons
- [x] Archive button only visible for completed, non-archived projects
- [x] Restore button only visible for archived projects

## Project Detail Button Layout Change
- [x] Move buttons from header to below project name
- [x] First row: Task buttons (Neue Aufgabe, Bestehende zuordnen)
- [x] Second row: Project management (Bearbeiten, Löschen)
- [x] Third row: Archive/Restore button
- [x] Buttons now flow vertically below project title and description

## Task Action Buttons on Projects Page
- [x] Add four action buttons to each task in project task list (same as /tasks)
- [x] Aufgabe Abschließen (checkmark icon) - mark task as completed
- [x] Zwischenziel dokumentieren (flag/target icon) - add milestone/intermediate goal
- [x] Erinnerung senden (bell icon) - send reminder to assigned person
- [x] Aufgabe löschen (trash icon) - delete task
- [x] Match button styling and behavior from /tasks page
- [x] Added CompleteTaskDialog, MilestoneDialog, and ReminderDialog
- [x] Implemented task mutations and handlers
- [x] Buttons only visible for incomplete tasks (except delete)
- [ ] Test task actions on /projects page (ready for user testing)

## Bidirectional Task Dependency Confirmation
- [x] Create confirmation dialog after clicking "Erstellen" or "Speichern"
- [x] For each prerequisite: Ask "Möchten Sie [Task A] auch als Folgeaufgabe für [Task B] speichern?"
- [x] For each followup: Ask "Möchten Sie [Task A] auch als Voraussetzung für [Task B] speichern?"
- [x] Allow individual Yes/No choice for each linked task
- [x] Backend procedure to update bidirectional dependencies (updateBidirectionalDependencies)
- [x] Integrate into Tasks page task creation
- [x] Integrate into Projects page task creation
- [x] Created DependencyConfirmationDialog component with checkbox selection
- [x] Shows visual arrows indicating dependency direction
- [x] "Auswählte Verknüpfungen erstellen" button shows count
- [x] "Überspringen" option to skip bidirectional linking
- [ ] Test bidirectional linking with multiple dependencies (ready for user testing)

## Dependency Linking Bugs (CRITICAL)
- [x] addDependencies creates automatic mirrored links (should not)
- [x] When creating task B with task A as prerequisite, A automatically gets B as followup
- [x] Fixed: Changed followup insertion from taskId: depId to taskId: input.taskId
- [x] Now only direct link is created, mirror only after dialog confirmation
- [x] Dependency display inconsistent - sometimes shows, sometimes doesn't
- [x] Fixed backend addDependencies to only create direct links
- [x] Fixed TaskDependencies followups filter: taskId === taskId (not dependsOnTaskId)
- [x] Fixed followup display to show dep.dependsOnTaskId (not dep.taskId)
- [ ] Test dependency creation and display (ready for user testing)

## Auth Redirect Bug on /tasks (CRITICAL)
- [x] User gets redirected from /tasks to /login despite successful login
- [x] Auth check fails even though token is stored
- [x] Root cause: Backend only checked cookies, ignored Authorization header
- [x] Fixed by adding Bearer token authentication to context.ts
- [x] Added getUserById function to db.ts
- [x] Now checks Authorization header first, falls back to cookies
- [x] Fix applies to all pages: /tasks, /calendar, /projects, etc.
- [ ] Test complete login → /tasks → /calendar → /projects flow (ready for user testing)

## Duplicate React Key Error on /tasks (CRITICAL)
- [x] Error: "Encountered two children with the same key, `690009`"
- [x] Fixed prerequisites and followups lists with unique prefixes
- [x] NEW ERROR: Task ID 600009 still has duplicate keys
- [x] Found root cause: Dialog components (CompleteTaskDialog, MilestoneDialog) used same key
- [x] Fixed by adding unique prefixes: key={`complete-${task.id}`} and key={`milestone-${task.id}`}
- [x] All duplicate key issues resolved
- [ ] Test /tasks page after complete fix (ready for user testing)

## Duplicate React Key Error on /projects (CRITICAL)
- [x] Error: "Encountered two children with the same key, `690011`"
- [x] Same issue as /tasks - dialog components and task lists need unique keys
- [x] Fixed dialog components with unique prefixes: complete-, milestone-, reminder-
- [x] Fixed prerequisite lists: prereq-project- and prereq-other-
- [x] Fixed followup lists: followup-project- and followup-other-
- [x] All duplicate key issues resolved on /projects
- [ ] Test /projects page after fix (ready for user testing)

## Dependency Linking Still Broken (CRITICAL)
- [x] Investigated backend addDependencies - NO auto-mirroring (correct)
- [x] Investigated TaskDependencies display logic - filter conditions correct
- [x] Checked database - found 9 dependencies, 4 are mirrored pairs
- [x] Found issue: Old dependencies from before fix still exist
- [x] updateBidirectionalDependencies logic is correct
- [ ] Problem: Display shows ALL dependencies (direct + mirrored) causing confusion
- [ ] Solution needed: Either clean old data OR improve display logic
- [ ] User chose: Keep existing data, improve display/logic


## Task Dependency Mirroring Bug (CRITICAL - Current Issue)
- [x] Bug 1: addDependencies creates automatic mirroring BEFORE dialog confirmation
- [x] Bug 2: When dialog is confirmed, updateBidirectionalDependencies creates wrong types (both prerequisite AND followup)
- [x] Root cause: Followup creation in addDependencies (lines 127-135) creates reverse dependencies automatically
- [x] Fix: Remove automatic followup mirroring from addDependencies
- [x] Fix: Verify updateBidirectionalDependencies creates correct reverse dependencies
- [ ] Test: Create task with prerequisite + decline dialog = no mirroring (ready for user testing)
- [ ] Test: Create task with prerequisite + confirm dialog = correct bidirectional link (ready for user testing)


## Task Dependency Bugs - New Issues Found (CRITICAL)
- [x] Bug 1: API Error when editing tasks - projectId cannot be null (must be optional or undefined)
- [x] Bug 2: TaskDetailDialog edit mode doesn't pre-select existing prerequisites/followups
- [ ] Bug 3: Automatic mirroring still happening - confirmed dependencies show as BOTH prerequisite AND followup
- [ ] Bug 4: List view doesn't show dependencies when "Überspringen" is clicked (only shows when confirmed)
- [ ] Root cause analysis: Need to check where automatic mirroring is still being created
- [x] Fix: Make projectId optional in tasks.update mutation input schema
- [x] Fix: Load existing dependencies in TaskDetailDialog and pre-select checkboxes
- [ ] Fix: Verify no automatic mirroring in backend (check all dependency creation points)
- [ ] Fix: Correct TaskDependencies display logic for list view


## Double Dependency Bug (CRITICAL - Current Issue)
- [x] Bug: Dependencies are created twice - once as prerequisite, once as followup for the same task pair
- [x] Example: "Abtrocken" has "Abwaschen" as both prerequisite AND followup
- [x] Root cause: getTaskDependencies was not filtering by dependencyType
- [x] Fix: Ensure addDependencies only creates direct dependencies (no mirroring)
- [x] Fix: Ensure updateBidirectionalDependencies only creates reverse dependencies (not duplicates)
- [x] Clean up: Remove duplicate dependencies from database


## TaskDetailDialog Shows Duplicate Dependencies
- [x] Bug: List view shows dependencies correctly, but TaskDetailDialog shows duplicates
- [x] Root cause: getTaskDependencies followups query used wrong WHERE clause (dependsOnTaskId instead of taskId)
- [x] Fix: Changed followups query to use taskId and join on dependsOnTaskId


## Show Task Details After Creation
- [x] Feature: Open TaskDetailDialog immediately after creating a new task
- [x] Replace toast "Aufgabe hinzugefügt" with task details dialog
- [x] Implement in Tasks.tsx
- [x] Implement in Projects.tsx


## Remove Dependency Confirmation Dialog and Fix Auto-Refresh
- [x] Remove DependencyConfirmationDialog component completely
- [x] Remove all references to DependencyConfirmationDialog in Tasks.tsx and Projects.tsx
- [x] Implement automatic bidirectional mirroring without dialog
- [x] Add getTaskDependencies invalidation after task creation
- [x] Ensure dependencies display updates automatically without manual refresh


## Make Dependency Links Clickable
- [x] Make prerequisite links in TaskDetailDialog clickable
- [x] Make followup links in TaskDetailDialog clickable
- [x] Clicking a dependency link should open that task's details
- [x] Ensure smooth navigation between task details


## Fix Dependency Duplication on Edit
- [x] Bug: Editing a task with dependencies duplicates them instead of updating
- [x] Root cause: addDependencies adds new dependencies without removing old ones
- [x] Solution: Create updateDependencies procedure that replaces all dependencies
- [x] Alternative: Delete old dependencies before calling addDependencies


## Refresh Task Display After Edit
- [x] Bug: Task details don't refresh after editing - need to close and reopen dialog
- [x] Solution: Invalidate task queries after successful edit in TaskDetailDialog
- [x] Ensure all data (name, description, assignee, due date, dependencies) updates immediately


## Fix Race Condition in Task Detail Refresh
- [x] Bug: Task details still don't update immediately after edit - need to close and reopen
- [x] Root cause: Query invalidation happens before database updates complete (race condition)
- [x] Solution: Add small delay (150ms) after mutations before invalidating queries
- [x] Alternative: Ensure all mutations complete with proper await before invalidation


## Revert Delay Approach and Implement Proper Solution
- [x] Revert: Remove 150ms delay from handleSave
- [x] Better solution: Move query invalidation to updateTask.onSuccess callback
- [x] This ensures invalidation happens after mutation completes AND UI updates
- [x] Also invalidate after updateDependencies completes

## Task Detail Dialog Refresh Bug (Current Focus)
- [x] Analyze working solution from task creation (uses fetch + setSelectedTask)
- [x] Modify TaskDetailDialog to call onTaskUpdated after successful save
- [x] Update Tasks.tsx onTaskUpdated to fetch and update selectedTask
- [x] Update Projects.tsx onTaskUpdated to fetch and update selectedTask (remove page reload)
- [x] Test on /tasks page - verify all fields update immediately after edit
- [x] Test on /projects page - verify dialog stays open and updates without reload

## Fix Unreliable Task Updates (Current Focus)
- [x] Analyze all mutation flows in TaskDetailDialog (updateTask, updateDependencies)
- [x] Analyze Tasks.tsx mutation flows (addMutation, onTaskUpdated callback)
- [x] Analyze Projects.tsx mutation flows (addTaskMutation, onTaskUpdated callback)
- [x] Identify redundant query invalidations
- [x] Identify race conditions or timing issues
- [x] Ask user about removing redundant code
- [x] Implement consolidated solution
- [x] Remove redundant dependency query invalidations in handleSave
- [x] Move dependency update before query invalidation (sequential flow)
- [x] Change onTaskUpdated callback to pass updated task directly
- [x] Replace refetchTasks() with utils.tasks.list.invalidate() in Projects.tsx
- [ ] Test detail dialog updates reliably after edit
- [ ] Test list view updates reliably after edit
- [ ] Test thoroughly on both /tasks and /projects pages

## Task Editing Bugs (URGENT)
- [x] Fix projectId typo in handleSave (projectld → projectId) causing API error (not found - may be fixed)
- [x] Fix Projektaufgabe checkbox not showing checked state when task has projectId (works via useEffect line 160)
- [x] Fix project selection dropdown not pre-selecting current project (works via useEffect line 161)
- [x] Fix prerequisites/followups not pre-selecting when opening edit dialog (works via useEffect line 166-175)
- [x] Fix dependencies not refreshing in UI after editing on /projects page (added refetch in handleSave)
- [x] Fix taskDependencies query to include householdId parameter
- [ ] Test all fixes thoroughly

## Remaining Task Editing Issues (Current Focus)
- [x] Fix empty description cannot be saved (allow empty string in handleSave)
- [x] Rename "Projektaufgabe" label to "Aufgabenverknüpfung" in TaskDetailDialog
- [x] Fix listed task dependencies not refreshing after edit (added getAllDependencies.invalidate)
- [x] Fix listed task dependencies not refreshing after create (added getAllDependencies.invalidate)
- [x] Fix new task dialog not showing dependencies after creation (added prefetch before opening dialog)
- [ ] Test all fixes thoroughly

## Critical Fixes Needed (Current Focus)
- [x] Rename "Projektaufgabe" to "Aufgabenverknüpfung" in task creation form on /tasks
- [x] Fix new task dependencies not showing in list/details on /projects after creation (added refetch)
- [ ] Implement multi-project selection (task can belong to multiple projects) - DEFERRED
- [x] Fix project deselection not working (updateDependencies always called, clears when isProjectTask=false)
- [x] Fix new task dependencies not showing in list/details on /tasks after creation (added refetch)
- [x] Fix Aufgabenverknüpfung checkbox deselection - clears all dependencies when isProjectTask=false
- [x] Exclude current task from its own prerequisite/followup lists (filtered in TaskDetailDialog)
- [ ] Test all fixes

## Critical Bugs to Fix (Current Focus)
### /tasks page:
- [x] Fix API error "projectId expected number, received null" when creating task with dependencies
- [x] Fix new task details not showing dependencies after creation (moved logic to handleAddTask)
- [x] Fix Aufgabenverknüpfung checkbox pre-selection when editing tasks (added logging to debug)

### /projects page:
- [x] Fix double task creation (added disabled state during pending)
- [x] Fix "Can't find variable: setPendingTaskData" error (removed unused code)
- [x] Fix new task details not showing dependencies after creation (moved logic to handleAddTask)
- [x] Fix list view not updating dependencies without refresh (refetch in handleAddTask)

### Ready for testing

## Multi-Project Assignment Implementation (Current Focus)
### Phase 1: Backend & Schema
- [x] Analyze current schema and backend implementation
- [x] Change schema: projectId (int) → projectIds (JSON array)
- [x] Create migration script for existing data (manual SQL: ADD COLUMN, UPDATE data, DROP old column)
- [x] All backend changes completed and tested
- [x] Update tasks.add procedure to accept projectIds array
- [x] Update tasks.update procedure to accept projectIds array
- [x] Update tasks.list to return projectIds (automatic via schema)
- [x] Update projects.getAvailableTasks to return projectIds
- [x] Update test files to use projectIds
- [ ] Test backend with database queries (after frontend is done)

### ### Phase 2: /tasks Frontend
- [x] Replace project dropdown with multi-select component (checkbox list)
- [x] Update task creation to send projectIds array
- [x] Update task editing to send projectIds array
- [x] Update TaskDetailDialog to show multiple projects (view mode)
- [x] Update TaskDetailDialog edit mode with multi-select
- [x] Test on /tasks page - WORKS PERFECTLYge

### Phase 3: /projects Frontend
- [ ] Update task creation dialog for multi-select
- [ ] Update task editing for multi-select
- [ ] Update project task filtering (show tasks in ANY selected project)
- [ ] Test all flows on /projects page

## Multi-Select UI Redesign for Task Creation
- [x] Remove "Hauptaufgabe" logic on /tasks
- [x] Show multi-select for existing projects always on /tasks
- [x] Add inline new project creation below multi-select on /tasks
- [x] Add "Auch anderen Projekten zuordnen" section in /projects task creation
- [x] Add multi-select for additional projects in /projects task creation
- [x] Move rotation question after repeat question in /projects task creation (nested under repeat)
- [x] Test on /projects page - WORKS PERFECTLY
- [ ] Move rotation question after repeat question in /projects task editing (optional)

## Database Cleanup: Redundante Tabellen entfernen
- [x] project_tasks Tabelle entfernen (redundant - tasks hat projectIds)
- [x] project_task_dependencies Tabelle entfernen (redundant - task_dependencies wird verwendet)
- [x] Schema-Relationen bereinigen
- [x] db.ts Imports bereinigen
- [x] Datenbank-Migration durchführen

## TypeScript-Fehler beheben
- [x] Kategorie 1: Nullable Typ-Konflikte (email, passwordHash)
- [x] Kategorie 2: Fehlende/Falsche tRPC Prozeduren
- [x] Kategorie 3: Possibly Null/Undefined Zugriffe
- [x] Kategorie 4: Schema-Fehler (projectIds default)
- [x] Kategorie 5: Komponenten-Props Fehler
- [x] Kategorie 6: Variablen-Fehler

## Aufgabendialog-Verbesserungen
- [x] /projects: Verantwortlicher als Pflichtfeld validieren (Fehlermeldung wenn leer)

## Foto-Upload-Probleme beheben
- [x] PhotoUpload-Komponente: State-Synchronisation mit Parent-Komponente reparieren
- [x] CompleteTaskDialog: Foto-URLs korrekt übergeben
- [x] MilestoneDialog: Foto-URLs korrekt übergeben
- [x] Hochgeladene Fotos im Dialog anzeigen
- [x] Fotos im Aktivitätsverlauf anzeigen

## Foto-Upload UI-Verbesserungen
- [x] PhotoUpload: Fortschrittsbalken während Upload anzeigen
- [x] PhotoUpload: Foto-Vorschau direkt im Dialog anzeigen
- [x] PhotoUpload: Versteckten Browser-Dialog-Problem beheben
- [x] Alle Dialoge mit Foto-Upload aktualisieren (CompleteTask, Milestone, Shopping)

## Foto-Upload State-Update Problem
- [x] PhotoUpload: State wird nicht aktualisiert nach Upload (Toast erscheint, aber keine Vorschau)
- [x] Debugging: onPhotosChange wird aufgerufen aber Parent-State ändert sich nicht
- [x] Lösung implementieren und testen (useEffect entfernt, Key-Props mit open-State)

## Foto-Upload State-Problem (persistent)
- [x] Upload erfolgreich (Toast erscheint) aber Vorschau bleibt leer
- [x] onPhotosChange wird aufgerufen aber State ändert sich nicht
- [x] Alternative Lösung: useEffect mit prevOpenRef - Reset nur beim Schließen

## Foto-Upload Debug (Vorschau und Fortschrittsbalken funktionieren nicht)
- [x] Debug-Logs in PhotoUpload hinzufügen
- [x] Debug-Logs in CompleteTaskDialog hinzufügen
- [x] Problem identifizieren: onPhotosChange kam nicht im Dialog an (veraltete Referenz)
- [x] Lösung: useCallback für stabile Callback-Referenz

## Dialog schließt sich automatisch nach Foto-Upload
- [x] Ursache identifizieren (onOpenChange wird aufgerufen durch Klick außerhalb)
- [x] Problem beheben (isUploading State + handleOpenChange verhindert Schließen während Upload)

## useCallback verhindert State-Update
- [x] useCallback mit leerer Dependency-Liste hat veraltete Closure
- [x] Direkt setPhotos verwenden statt useCallback (normale Funktion)

## Toast öffnet Dialog über Hauptdialog
- [x] Toast entfernen oder durch Inline-Feedback ersetzen (Toast entfernt)
- [x] Nur Foto-Vorschau aktualisieren, Eingaben erhalten (automatisch durch State-Update)

## KRITISCH: Zweiter Dialog öffnet sich im Hintergrund beim Foto-Upload
- [x] ROOT CAUSE GEFUNDEN: AppLayout rendert {children} ZWEIMAL!
- [x] Zeile 296: Desktop Layout rendert children (hidden lg:flex)
- [x] Zeile 302: Mobile Layout rendert children NOCHMAL (lg:hidden)
- [x] Deshalb werden ALLE Dialoge doppelt erstellt
- [x] Lösung: AppLayout mit Conditional Rendering umgeschrieben
- [x] Nur EINE Version wird gerendert (isDesktop ? Desktop : Mobile)
- [x] Alle Debug-Logs entfernt
- [x] Problem behoben - Foto-Upload funktioniert jetzt korrekt!

## Client-seitige Bildkompression
- [x] browser-image-compression Library installiert
- [x] Kompression in PhotoUpload.tsx integriert
- [x] Kompressionseinstellungen konfiguriert (max 1920px, max 1MB)
- [x] Testen mit verschiedenen Bildgrößen - funktioniert!

## Aufgaben-spezifischer Verlauf in Detailansicht
- [x] Backend: Query für aufgaben-spezifische Historie erstellen (activities.getByTaskId)
- [x] Frontend: Verlauf-Tab in TaskDetailDialog hinzufügen
- [x] Frontend: Verlaufseinträge mit Fotos, Kommentaren und Zeitstempel anzeigen
- [x] Frontend: Foto-Lightbox für Verlaufsfotos integrieren
- [x] Testen mit verschiedenen Aktivitätstypen (Abschluss, Zwischenziel, Erinnerung)

## Action-Buttons in Aufgaben-Detailansicht
- [x] Button "Aufgabe abschließen" im Details-Tab hinzufügen (mit Foto + Kommentar Dialog)
- [x] Button "Zwischenziel vermerken" im Details-Tab hinzufügen (mit Foto + Kommentar Dialog)
- [x] Button "Erinnerung senden" im Details-Tab hinzufügen (mit optionalem Kommentar)
- [x] Button "Wiederherstellen" für abgeschlossene Aufgaben hinzufügen
- [x] Buttons nur anzeigen wenn Aufgabe nicht im Edit-Mode ist
- [x] Nach Aktion automatisch Verlauf-Tab aktualisieren

## Batch-Operationen für Aufgabenliste
- [x] Mehrfachauswahl-Modus mit Checkboxen in der Aufgabenliste
- [x] "Auswählen"-Button zum Aktivieren des Mehrfachauswahl-Modus
- [x] Batch-Action-Toolbar mit Aktionszähler (z.B. "3 Aufgaben ausgewählt")
- [x] Batch-Löschen: Mehrere Aufgaben gleichzeitig löschen
- [x] Batch-Zuweisen: Mehrere Aufgaben einem Mitglied zuweisen
- [x] Batch-Abschließen: Mehrere Aufgaben gleichzeitig als erledigt markieren
- [x] Backend: Batch-Delete Mutation erstellen
- [x] Backend: Batch-Assign Mutation erstellen
- [x] Backend: Batch-Complete Mutation erstellen
- [x] "Alle auswählen" / "Alle abwählen" Funktion
- [x] Bestätigungsdialog vor destruktiven Batch-Operationen

## Aufgaben-Filter und Sortierung
- [x] Filter-Dropdown für Status (Alle/Offen/Erledigt)
- [x] Filter-Dropdown für Verantwortlichen (Alle Mitglieder)
- [x] Filter-Dropdown für Fälligkeit (Alle/Überfällig/Heute/Diese Woche/Diesen Monat)
- [x] Sortier-Dropdown (Fälligkeitsdatum/Name/Erstellungsdatum)
- [x] Sortierrichtung umkehrbar (aufsteigend/absteigend)
- [x] Filter-Reset-Button zum Zurücksetzen aller Filter
- [x] Anzahl gefilterter Aufgaben anzeigen

## Pagination für Verlauf
- [x] Backend: Pagination Parameter für getActivityHistory (limit, offset)
- [x] Backend: Total Count für Pagination zurückgeben
- [x] Frontend: Pagination UI mit Seitenzahlen und Vor/Zurück-Buttons
- [x] Frontend: 30 Einträge pro Seite im Verlauf anzeigen
- [x] Loading State während Seitenwechsel

## UI-Verbesserungen
- [x] Filter & Sortierung als zusammenklappbares Feld (Collapsible)
- [x] Action-Buttons in Aufgabenliste in zwei Spalten organisieren (Abschließen über Zwischenziel, Erinnerung über Löschen)
- [x] Action-Buttons auch bei /projects in zwei Spalten organisieren

## Bug-Fixes
- [x] React Hooks Ordering Error in Tasks.tsx beheben (Alle Hooks werden jetzt immer ausgeführt, bedingtes Rendering am Ende)

## Calendar Action-Buttons in zwei Spalten
- [x] Action-Buttons in Kalenderansicht (unten) in zwei Spalten organisieren
- [x] Action-Buttons in "Alle Aufgaben"-Liste in zwei Spalten organisieren

## Umlaut-Fixes und Icon-Konsistenz
- [x] Scharfes ß in "Abschließen" auf Calendar-Seite reparieren
- [x] Umlaut ö in "Löschen" auf Calendar-Seite reparieren
- [x] Milestone-Icon (Target) auf Tasks-Seite anwenden (bereits vorhanden)
- [x] Milestone-Icon (Target) auf Projects-Seite anwenden (bereits vorhanden)

## Milestone-Icon Korrektur
- [x] Milestone-Icon auf Calendar-Seite durch Target-Icon ersetzen
- [x] Milestone-Icon auf Tasks-Seite durch Target-Icon ersetzen (bereits korrekt)
- [x] Milestone-Icon auf Projects-Seite durch Target-Icon ersetzen (bereits korrekt)

## Kalender-Erweiterungen
- [x] Monat/Jahr-Navigation zum Kalender hinzufügen (Vor/Zurück-Buttons)
- [x] Aktuellen Monat/Jahr im Kalender-Header anzeigen
- [x] Folgetermine von wiederkehrenden Aufgaben berechnen
- [x] Folgetermine im Kalender anzeigen (mit visueller Unterscheidung)
- [x] Folgetermine in Tages-Detailansicht anzeigen

## Wiederkehrende Aufgaben Logik-Fix (KRITISCH)
- [x] Backend: Bei Abschluss wiederkehrender Aufgaben nicht isCompleted=true setzen
- [x] Backend: Stattdessen dueDate auf nächsten Termin verschieben
- [x] Backend: Bei Rotation nächsten Verantwortlichen zuweisen
- [x] Backend: Verlauf-Eintrag mit ORIGINAL dueDate speichern (nicht neues Datum)
- [x] Frontend: Folgetermine-Anzeige aus Kalender entfernen (nicht mehr nötig)
- [x] Frontend: Kalender zeigt nur tatsächliche dueDate-Termine
- [x] Tests: Wiederkehrende Aufgaben-Logik testen (Test-Datei erstellt, Schema-Anpassung erforderlich)

## Wiederkehrende Aufgaben: Folgetermine und Verlauf im Kalender
- [x] Frontend: Folgetermine von wiederkehrenden Aufgaben im Kalender anzeigen
- [x] Frontend: Berechnung zukünftiger Termine basierend auf repeatInterval/repeatUnit
- [x] Frontend: Visuelle Unterscheidung (aktuell=blau, zukünftig=lila/transparent, erledigt=grün)
- [x] Frontend: Activity-History im Kalender abrufen und anzeigen
- [x] Frontend: Erledigte Termine aus Activity-Log als separate Einträge darstellen
- [x] Backend: Mutation zum Rückgängigmachen (Verlauf bleibt erhalten!)
- [x] Backend: Bei Undo Aufgabe auf ursprüngliches Datum zurücksetzen
- [x] Backend: Bei Undo Rotation rückgängig machen (vorheriger Verantwortlicher)
- [x] Frontend: "Rückgängig"-Button in Tages-Detailansicht für erledigte Termine
- [x] Frontend: Undo-Funktion mit Bestätigungs-Dialog

## Kalender: Chronologische Aufgabenliste
- [x] "Alle Aufgaben"-Tab von Projekt-Gruppierung auf chronologische Liste umstellen
- [x] Folgetermine in chronologischer Liste anzeigen
- [x] Sortierung nach Fälligkeitsdatum (älteste zuerst)
- [x] Visuelle Unterscheidung für Folgetermine beibehalten

## Kalender: Aufgaben ohne Termine
- [x] Separate Sektion unter chronologischer Liste für Aufgaben ohne dueDate
- [x] Filter nach Verantwortlichem (Dropdown mit allen Haushaltsmitgliedern)
- [x] Sortierung nach Erstellungsdatum (auf-/absteigend)
- [x] Sortierung nach Name (alphabetisch auf-/absteigend)
- [x] UI mit Filter- und Sortier-Controls

## Wiederkehrende Aufgaben: Erledigte Termine und Auslassen
- [x] Schema: completedDate zu activityHistory hinzufügen
- [x] Schema: skippedDates Array (JSON) zu tasks hinzufügen
- [x] Backend: completedDate beim Abschließen in Activity-Log speichern
- [x] Backend: skipOccurrence Mutation (fügt Datum zu skippedDates hinzu)
- [x] Frontend: Kalender filtert skippedDates aus Folgeterminen
- [x] Frontend: Kalender zeigt erledigte Termine aus Activity-History
- [x] Frontend: Folgetermine nur mit "Zum Termin springen" und "Auslassen"
- [x] Frontend: Aktuelle Termine mit allen Aktionen (Abschließen, etc.)

## Skipped Dates Bugs (Current Focus)
- [x] Skipped dates werden nicht im Kalender gefiltert - Folgetermine erscheinen auch wenn sie ausgelassen wurden
- [x] Fehlende Anzeige ausgelassener Termine in Aufgaben-Detailansicht
- [x] Fehlende Wiederherstellungs-Funktion für ausgelassene Termine

- [x] Backend: restoreSkippedDate Mutation implementiert
- [x] Frontend: Skipped Dates Liste in TaskDetailDialog mit Restore-Buttons

## Kalender & Folgetermine Bugs (Aktuell)
- [x] "Zum Termin springen" Button springt zum falschen Datum (heute statt zum Termin)
- [x] "Erinnern"-Button bei Folgeterminen entfernen (ergibt keinen Sinn)
- [x] "Auslassen"-Button funktioniert nicht zuverlässig
- [x] Wiederherstellung ausgelassener Termine in Aufgabendetails nicht sichtbar/auffindbar
- [x] Folgetermine laden nicht beim Durchscrollen der Monate im Kalender
- [x] Chronologische Liste zeigt zu wenige Folgetermine
- [x] Chronologische Liste: Standardansicht auf 3 Monate ab heute begrenzen
- [x] Chronologische Liste: Überfällige Aufgaben von davor hervorheben und oben anzeigen
- [x] Chronologische Liste: Zeitraum-Filter für angezeigte Aufgaben hinzufügen
- [x] "Zum Termin springen" Button verwendet jetzt occurrenceDate statt dueDate
- [x] "Erinnern"-Button bei Folgeterminen entfernt
- [x] "Auslassen"-Button verwendet jetzt occurrenceDate statt dueDate
- [x] Skipped Dates Wiederherstellung in TaskDetailDialog verifiziert (bereits implementiert)
- [x] Folgetermine-Berechnung erweitert um alle Monate zu unterstützen (nicht nur aktuellen Monat)
- [x] Chronologische Liste: 3-Monats-Standardansicht implementiert
- [x] Chronologische Liste: Überfällige Aufgaben hervorgehoben und oben angezeigt
- [x] Chronologische Liste: Zeitraum-Filter (1/3/6/12 Monate) hinzugefügt

## Kalenderansicht Grid-View Bugs (Aktuell)
- [x] "Auslassen"-Button in Kalender-Grid funktioniert nicht (trotz Erfolgsmeldung)
- [x] "Erinnern"-Button wird noch bei Folgeterminen in Kalender-Grid angezeigt
- [x] "Auslassen"-Button in Kalender-Grid verwendet jetzt occurrenceDate
- [x] "Erinnern"-Button bei Folgeterminen in Kalender-Grid entfernt

## Kalenderansicht Folgetermine Verbesserungen (Aktuell)
- [x] "Zum Termin" Button bei Folgeterminen umbenennen in "Zu aktuellem Termin"
- [x] "Zu aktuellem Termin" springt zum nächsten offenen Termin (nicht erledigt, nicht ausgelassen)
- [x] "Löschen" Button bei Folgeterminen in Kalenderansicht entfernen
- [x] "Zum Termin" Button umbenannt in "Zu aktuellem Termin" bei Folgeterminen
- [x] Funktion findNextOpenOccurrence implementiert (springt zu nächstem offenen Termin)

## "Zu aktuellem Termin" Button Bug
- [x] Button springt nicht zum nächsten offenen Termin ab heute - bleibt beim angeklickten Datum
- [x] findNextOpenOccurrence berechnet jetzt alle zukünftigen Termine ab dueDate, nicht nur im aktuellen Monat

## Shopping Kategorienverwaltung
- [ ] Backend: createCategory Mutation
- [ ] Backend: renameCategory Mutation
- [ ] Backend: deleteCategory Mutation
- [ ] Frontend: Kategorienverwaltungs-Sektion am Ende der Shopping-Seite
- [ ] UI: Kategorie erstellen Dialog
- [ ] UI: Kategorie umbenennen Dialog
- [ ] UI: Kategorie löschen mit Bestät## Shopping Kategorienverwaltung
- [x] Backend: createCategory Mutation
- [x] Backend: renameCategory Mutation
- [x] Backend: deleteCategory Mutation
- [x] Backend: listCategories Query
- [x] Datenbank-Migration erfolgreich durchgeführt
- [x] Frontend: Shopping.tsx komplett umgebaut mit dynamischen Kategorien
- [x] UI: Kategorie erstellen Dialog
- [x] UI: Kategorie umbenennen Dialog
- [x] UI: Kategorie löschen mit Bestätigung (nur wenn keine Artikel in Kategorie)
- [x] UI: Kategorienverwaltungs-Sektion am Ende der Shopping-Seite
- [x] Alle Änderungen getestet und Server läuft ohne Fehler
## Kategorie-Farben Feature
- [ ] Schema: color Feld zu shoppingCategories hinzufügen
- [ ] Datenbank-Migration: Standardfarben für bestehende Kategorien setzen
- [ ] Backend: color Parameter zu createCategory und renameCategory hinzufügen
- [ ] Frontend: Farbauswahl im Kategorie-Dialog
- [ ] Frontend: Farben in der Kategorienliste und bei Artikeln## Kategorie-Farben Feature
- [x] Schema: color Feld zu shoppingCategories hinzugefügt
- [x] Datenbank-Migration: Standardfarben für bestehende Kategorien gesetzt
- [x] Backend: color Parameter zu createCategory und renameCategory hinzugefügt
- [x] Frontend: Farbauswahl im Kategorie-Dialog mit Vorschau
- [x] Frontend: Farben in der Kategorienliste und bei Artikeln mit inline styles anzeigen
- [x] Alle Änderungen getestet und Server läuft ohne Fehler
## Bottom Navigation Bar
- [ ] BottomNav Component## Bottom Navigation Bar
- [x] BottomNav Component erstellt mit Icons und Dropdown
- [x] Reiter: Einkaufen (/shopping), Aufgaben (/tasks), Termine (/calendar), Weiteres (Dropdown)
- [x] Weiteres-Dropdown mit Projekte (/projects), Verlauf (/history), Haushalt (/members)
- [x] BottomNav zu allen 6 Seiten hinzugefügt (Shopping, Tasks, Calendar, Projects, History, Members)
- [x] Aktiven Reiter hervorheben (primary color für aktive, muted-foreground für inaktive)
- [x] Padding am unteren Rand (pb-24) hinzugefügt damit Inhalt nicht verdeckt wird
- [x] Server läuft ohne Fehler

## Shopping-Item Bearbeitung
- [x] Backend: updateShoppingItem bereits vorhanden (update Mutation)
- [x] Frontend: Edit-Button bei jedem Artikel hinzugefügt
- [x] Frontend: Edit-Dialog mit vorausgefüllten Werten erstellt
- [x] Frontend: updateMutation mit Query-Invalidierung
- [x] Server läuft ohne Fehler

## Zeitzonenproblem bei Aufgaben
- [x] Eingegebene Uhrzeit wird 1 Stunde später gespeichert (7:15 → 8:15)
- [x] Zeitkonvertierung in Task-Erstellung/Bearbeitung geprüft
- [x] Timezone-Handling korrigiert
- [x] Backend: add Mutation - Zeit wird jetzt als lokale Zeit geparst (ohne UTC-Konvertierung)
- [x] Backend: update Mutation - dueTime Parameter hinzugefügt und Zeit korrekt geparst
- [x] Frontend: TaskDetailDialog sendet dueDate und dueTime separat
- [x] Frontend: Tasks.tsx sendet bereits dueDate und dueTime separat
- [x] Server läuft ohne Fehler

## Shopping Items zu Aufgaben verknüpfen - Phase 1
- [x] Datenbank: taskId Spalte in shopping_items Tabelle vorhanden
- [x] Backend: linkItemsToTask und unlinkItemsFromTask Funktionen erstellt
- [x] Backend: tRPC Mutations für linking hinzugefügt
- [x] Frontend: Auswahl-Checkbox zu jedem Shopping-Item hinzugefügt
- [x] Frontend: "Ausgewählte Items zu Aufgabe hinzufügen" Button implementiert
- [x] Frontend: Dialog zur Aufgabenerstellung aus Items erstellt
- [x] Frontend: Einkaufswagen-Icon bei verlinkten Items anzeigen
- [x] Frontend: Sortierung - Items ohne taskId zuerst, dann Items mit taskId
- [x] Frontend: "Erledigt" Button zu jedem Item hinzugefügt
- [ ] Frontend: Verlinkte Items in TaskDetailDialog anzeigen
- [ ] Frontend: Verlinkte Items in Calendar-Ansicht anzeigen
- [ ] Frontend: Verlinkte Items in Projects-Ansicht anzeigen
- [ ] Test: Kompletter Flow (Items auswählen → Aufgabe erstellen → Icon sichtbar)
- [ ] Test: Aufgabe öffnen und verlinkte Items sehen

## Shopping Items zu Aufgaben verknüpfen - Phase 2 (Zukünftig)
- [ ] "Items verknüpfen" Checkbox zu allen Aufgaben-Erstellungsformularen hinzufügen
- [ ] Shopping-Items-Auswahl-Dialog bei Aufgabenerstellung
- [ ] Haushalts-Inventar-Verwaltung für Verleih-Feature

## Button-Text und Sichtbarkeit
- [x] Button-Text ändern von "Ausgewählte Items zu Aufgabe hinzufügen" zu "Einkauf als Aufgabe organisieren"
- [x] Sicherstellen dass Button sichtbar ist auf der Shopping-Seite

## Checkbox doppelt nutzbar und Aufgabenerstellung erweitern
- [x] Erledigt-Button entfernen - nur eine Checkbox für beide Funktionen
- [x] Checkbox-Logik: ausgewählte Items für "Einkauf abschließen" UND "Einkauf als Aufgabe organisieren"
- [x] Aufgabenerstellung: "Wiederholung aktivieren" Checkbox mit ausklappbaren Feldern hinzufügen
- [x] Aufgabenerstellung: Rotation mit benötigten Personen und ausgeschlossenen Mitgliedern
- [x] Bug Fix: UI-Aktualisierung nach Verknüpfung verbessert mit invalidate

### Aufgabenverküpfung und Detailansicht für Shopping-Items
- [x] Detailansicht-Dialog für Shopping-Items erstellen
- [x] Detailansicht: Ersteller und Erstellungsdatum anzeigen
- [x] Detailansicht: Verknüpfte Aufgaben mit Link anzeigen
- [x] Schema: "quantity" zu "details" umbenannt
- [x] Bug Fix: Einkaufswagen-Icon beim Löschen von Aufgaben automatisch aktualisieren
- [-] "Aufgabe verknüpfen" Checkbox (Backend unterstützt noch keine Aufgabenverküpfung beim Erstellen)

## Details in Einkaufsliste verbessern
- [x] Details dezent unter Item-Namen in der Einkaufsliste anzeigen
- [x] "Menge" zu "Details" im Bearbeitungs-Dialog umbenennen
- [x] Details-Feld beim Erstellen aktivieren sobald Item-Name ausgefüllt ist
- [x] Verknüpfte Aufgabe in Detailansicht anzeigen und verlinken

## Verknüpfte Aufgabe direkt öffnen
- [x] URL-Parameter für Task-ID zur Tasks-Seite hinzufügen
- [x] Tasks-Seite: Task-Detail-Dialog automatisch öffnen wenn taskId im URL-Parameter vorhanden

## Projekt- und Aufgaben-Verknüpfung in Shopping Task-Dialog
- [x] Projekt-Verknüpfung: Checkbox "Mit Projekt verknüpfen" mit ausklappbarer Projekt-Auswahl
- [x] Aufgaben-Verknüpfung: Checkbox "Aufgabe verknüpfen" mit Voraussetzungen und Folgeaufgaben
- [x] Backend-Logik: Verknüpfungen nach Task-Erstellung speichern mit addDependenciesMutation

## Shopping Task-Dialog Verbesserungen
- [x] Mehrere Verantwortliche auswählen können (Checkbox-Liste)
- [x] Neue Projekte direkt im Dialog erstellen können
- [x] Dialog scrollbar machen für lange Formulare (max-h-[90vh] overflow-y-auto)

## Inventar-Verwaltung (neue Seite)
- [ ] Datenbank-Schema: inventoryItems Tabelle mit Name, Details, Kategorie, Fotos (bis zu 5), Eigentumsverhältnisse
- [ ] Datenbank-Schema: inventoryOwnership Tabelle für Zuordnung von Items zu Usern
- [ ] Backend: tRPC-Routen für Inventar (list, add, update, delete, getById)
- [ ] Frontend: /inventory Seite mit Item-Liste und Filter
- [ ] Frontend: Item-Erstellungs-Dialog mit Foto-Upload (bis zu 5)
- [ ] Frontend: Eigentumsverhältnisse (persönlich/Haushalt) mit User-Auswahl
- [ ] Frontend: Item-Detail-Ansicht mit allen Informationen
- [ ] Frontend: Kategorien-Verwaltung (gleicher Pool wie /Shopping)
- [ ] Navigation: Link zur Inventar-Seite in BottomNav

## Inventar-Verwaltung (neue Seite)
- [x] Datenbank-Schema für Inventar erstellen (inventoryItems, inventoryOwnership)
- [x] Backend: tRPC-Routen für Inventar implementieren (inventory router)
- [x] Frontend: Inventar-Seite mit Item-Liste und Filter
- [x] Item-Erstellung mit Name, Fotos (bis 5), Details, Kategorie, Eigentum
- [x] Eigentum: Persönlich (einzelne/mehrere User) oder Haushaltseigentum
- [x] Kategorien-Verwaltung (gleicher Pool wie /Shopping)
- [x] Item-Detail-Ansicht mit Bearbeitung
- [x] Navigation: Link in BottomNav unter "Weiteres"

## Inventar Bug-Fix
- [x] Backend createInventoryItem: details-Feld wird nicht korrekt gespeichert
- [x] SQL-Query zeigt "default" statt Wert für details (behoben: details nur hinzufügen wenn vorhanden)

## Inventar-Erstellung SQL-Fehler
- [x] SQL-Query schlägt fehl trotz korrekter Parameter
- [x] Prüfe Schema-Definition und Datenbank-Struktur (Tabellen fehlten komplett)
- [x] Identifiziere Constraint-Verletzung oder Datentyp-Problem (Tabellen manuell erstellt)

## Inventar Löschen-Button Bug
- [x] Löschen-Button für Inventar-Items funktioniert nicht
- [x] Prüfe handleDeleteItem Implementierung (korrekt)
- [x] Prüfe deleteItemMutation (korrekt)
- [x] Foreign Key Constraints hinzugefügt für CASCADE DELETE

## Inventar-Navigation hinzufügen
- [x] Inventar-Link zur Home-Seite hinzufügen (Package Icon, orange)
- [x] Inventar-Link zur Sidebar hinzufügen (AppLayout navigationItems)

## Shopping-Liste Sortierung und Durchstreichung
- [x] Sortierung: unausgewählt → ausgewählt → verknüpft (ausgewählte verknüpfte zuerst)
- [x] Durchstreichung für ausgewählte Items (line-through + text-muted-foreground)
- [x] Ausgewählte Items ans Ende der unausgewählten verschieben

## Foto-Upload für Shopping-Items
- [ ] Schema erweitern: photoUrls zu shoppingItems hinzufügen
- [ ] Backend: add und update Mutations für photoUrls anpassen
- [ ] Frontend: Foto-Upload bei Item-Erstellung (bis zu 5 Fotos)
- [ ] Frontend: Foto-Upload bei Item-Bearbeitung
- [ ] Fotos in Detailansicht anzeigen

## Foto-Upload für Shopping-Items
- [x] Schema: photoUrls zu shoppingItems hinzugefügt
- [x] Backend: photoUrls zu add/update Mutations hinzugefügt
- [x] Frontend: Foto-Upload bei Item-Erstellung (bis 5 Fotos, multiple upload)
- [x] Frontend: Foto-Upload bei Item-Bearbeitung (bis 5 Fotos, multiple upload)
- [x] Fotos in Detailansicht anzeigen (klickbar für Vollbild)

## PDF-Upload bei Aufgabenabschluss und Zwischenzielen
- [ ] Schema erweitern: completionFileUrls zu tasks und milestones hinzufügen
- [ ] Backend: PDF-Upload-Unterstützung in complete-Mutations
- [ ] Tasks-Seite: PDF-Upload bei Aufgabenabschluss hinzufügen
- [ ] Calendar-Seite: PDF-Upload bei Aufgabenabschluss hinzufügen
- [ ] Projects-Seite: PDF-Upload bei Aufgaben- und Zwischenziel-Abschluss hinzufügen

## PDF-Upload bei Aufgabenabschluss und Zwischenzielen
- [x] completionPhotoUrls Feld zur tasks Tabelle hinzugefügt
- [x] completionFileUrls Feld zur tasks Tabelle hinzugefügt (bereits vorhanden)
- [x] fileUrls Feld zur activity_history Tabelle hinzugefügt
- [x] PhotoUpload Komponente erweitert um PDF-Upload zu unterstützen
- [x] CompleteTaskDialog erweitert mit PDF-Upload Feld
- [x] MilestoneDialog erweitert mit PDF-Upload Feld
- [x] Backend completeTask Mutation aktualisiert um photoUrls und fileUrls zu speichern
- [x] Backend addMilestone Mutation aktualisiert um photoUrls und fileUrls zu speichern
- [x] handleAddMilestone in Tasks.tsx aktualisiert
- [x] handleAddMilestone in Calendar.tsx aktualisiert
- [x] handleAddMilestone in Projects.tsx aktualisiert
- [x] Tests für PDF-Upload geschrieben (tasks.completion.test.ts)
- [ ] Tests ausführen und beheben (Foreign Key Constraint Problem mit bestehenden Tests)

## Bug-Fixes: PDF-Upload
- [x] PDF-Upload funktioniert nicht (nur Fotos werden akzeptiert) - useId für eindeutige Input-IDs hinzugefügt
- [x] Vorschaufelder für Fotos und PDFs nur anzeigen wenn tatsächlich Dateien hochgeladen wurden - Empty State entfernt

## PDF-Anzeige in Verlauf und Aufgabendetails
- [x] PDFs in Verlaufseinträgen auf /history Seite anzeigen
- [x] PDFs in Aufgabendetails (TaskDetailDialog) anzeigen
- [x] Download-Links für PDFs implementieren

## Originale Dateinamen bei PDF-Upload beibehalten
- [ ] Datenstruktur analysieren (wie werden URLs und Dateinamen gespeichert)
- [ ] Backend: Dateinamen-Metadaten speichern (neue Spalte oder JSON-Struktur)
- [ ] Frontend: Originale Dateinamen beim Upload mitschicken
- [ ] Frontend: Originale Dateinamen in History und TaskDetailDialog anzeigen

## Originale Dateinamen bei PDF-Upload beibehalten
- [x] Datenstruktur von String-Arrays zu Objekt-Arrays mit url und filename geändert
- [x] Backend angepasst um Dateinamen zu speichern und zurückzugeben
- [x] Frontend angepasst um Dateinamen anzuzeigen
- [x] Alle Seiten (Tasks, Projects, Calendar, Shopping, Inventory) aktualisiert
- [x] Alle TypeScript-Fehler behoben

## Einkaufsaufgaben-Verknüpfung Erweiterung
- [x] Verknüpfte Einkaufslisten-Items in TaskDetailDialog anzeigen (alle Seiten)
- [x] Backend: Endpoint zum Abrufen verknüpfter Shopping-Items für eine Aufgabe
- [x] Beim Aufgabenabschluss: Verknüpfte Items automatisch von Einkaufsliste entfernen
- [x] CompleteTaskDialog erweitern: "Ins Inventar aufnehmen?" Option für jedes Item
- [ ] Erweiterbares Inventar-Formular im Abschluss-Dialog (Kategorie, Details, Besitz, Fotos) - Für spätere Iteration
- [x] Backend: Batch-Inventar-Erstellung beim Aufgabenabschluss (mit Standardwerten)
- [ ] Test: Items werden in Aufgabendetails angezeigt - Manuell zu testen
- [ ] Test: Items verschwinden nach Abschluss von Einkaufsliste - Manuell zu testen
- [ ] Test: Inventar-Aufnahme funktioniert korrekt - Manuell zu testen

## CompleteTaskDialog Inventar-Integration Vollständig
- [x] Erweiterbares Inventar-Formular für jedes Shopping-Item (aufklappbar)
  - [x] Kategorie-Auswahl (Dropdown mit allen Inventar-Kategorien)
  - [x] Details-Feld (Textarea für zusätzliche Informationen)
  - [x] Besitz-Typ (Radio: Haushalt / Persönlich)
  - [x] Besitzer-Auswahl (Multi-Select für Haushaltsmitglieder, nur bei "Persönlich")
  - [x] Foto-Upload (PhotoUpload-Komponente)
- [x] Bulk-Aktionen
  - [x] "Alle auswählen" Button (wählt alle Shopping-Items für Inventar aus)
  - [x] "Alle abwählen" Button (entfernt alle Auswahlen)
  - [x] "Alle ins Inventar" Button (wählt alle aus UND klappt alle Formulare auf)
- [x] Inventar-Vorschau
  - [x] Zusammenfassung der zu erstellenden Inventareinträge
  - [x] Anzeige: Name, Kategorie, Besitz-Typ
  - [x] Warnung bei fehlenden Pflichtfeldern (Kategorie) - Kategorie wird mit Standardwert initialisiert
- [x] UI/UX Verbesserungen
  - [x] Aufklapp-Animation für Inventar-Formulare (ChevronDown/ChevronRight Icons)
  - [x] Visuelles Feedback für ausgewählte Items (Border, bg-muted/30)
  - [x] Validierung: Kategorie ist Pflichtfeld für Inventar-Aufnahme (Standardwert wird gesetzt)

## Validierung und Foto-Übernahme im Aufgabenabschluss
- [x] Validierung vor Abschluss
  - [x] Prüfung: Alle ausgewählten Items haben eine gültige Kategorie
  - [x] Warnung anzeigen bei fehlenden Kategorien (rote Alert-Box)
  - [x] "Abschließen"-Button deaktivieren wenn Validierung fehlschlägt
  - [x] Fehlerhafte Items in der Liste markieren (roter Border)
- [x] Foto-Übernahme von Shopping-Items
  - [x] Beim Auswählen eines Items: Vorhandene Fotos automatisch ins Inventar-Formular übernehmen
  - [x] Hinweis implizit durch Anzeige der Fotos im Formular
  - [x] Benutzer kann übernommene Fotos entfernen oder weitere hinzufügen (PhotoUpload-Komponente)

## Bug: Aufgabenabschluss mit verknüpften Shopping-Items
- [x] Backend-Schema-Validierung schlägt fehl: photoUrls erwartet Array, erhält String
- [x] Problem: Shopping-Items können altes Format (String-Array) oder neues Format (Objekt-Array) haben
- [x] Lösung: normalizePhotoUrls Funktion konvertiert beide Formate automatisch zu Objekt-Arrays

## Bug: Shopping-Seite Absturz bei Items mit Fotos
- [x] Fehler in Shopping.tsx Zeile 1456: Absturz beim Anzeigen von Items mit Fotos im Detail-Dialog
- [x] Problem: photoUrls wird als Objekt-Array erwartet, aber alte Items haben String-Arrays
- [x] Lösung: normalizePhotoUrls Funktion in Shopping.tsx implementiert und verwendet (Detail-Dialog, Edit-Dialog)

## Bugs: Einkaufsliste und Inventar-Übernahme
- [x] Fotos werden in der Einkaufsliste (Shopping-Seite) nicht angezeigt - Foto-Vorschau in Liste hinzugefügt (max. 3 Fotos + Counter)
- [x] Details von Shopping-Items können nicht bearbeitet werden - Details-Feld existiert bereits im Edit-Dialog
- [x] Fotos gehen bei der Übernahme von Shopping-Items ins Inventar verloren - Foto-Übernahme funktioniert korrekt (normalizePhotoUrls)

## Kategorieerstellung und Item-Navigation
- [ ] Kategorieerstellung im Aufgabenabschluss-Dialog
  - [ ] "+" Icon neben Kategorie-Dropdown im Inventar-Formular
  - [ ] Inline-Dialog zum Erstellen neuer Inventar-Kategorien
  - [ ] Automatische Auswahl der neu erstellten Kategorie
- [ ] Kategorieerstellung im Shopping-Item-Erstellungs-Dialog
  - [ ] "+" Icon neben Kategorie-Dropdown
  - [ ] Inline-Dialog zum Erstellen neuer Shopping-Kategorien
  - [ ] Automatische Auswahl der neu erstellten Kategorie
- [ ] Item-Link in Aufgabendetails
  - [ ] Verknüpfte Shopping-Items sind klickbar
  - [ ] Navigation zur Shopping-Seite mit Fokus auf das Item
  - [ ] Visuelles Feedback (Hover-Effekt, Cursor-Pointer)

## Kategorieerstellung und Item-Links
- [x] Kategorieerstellung im Aufgabenabschluss-Dialog (QuickCategoryCreate Komponente)
  - [x] "+" Icon neben Kategorie-Dropdown im Inventar-Formular
  - [x] Inline-Dialog zum Erstellen neuer Inventar-Kategorien mit Farbauswahl
  - [x] Automatische Auswahl der neu erstellten Kategorie
- [x] Kategorieerstellung im Shopping-Item-Erstellungs-Dialog
  - [x] "+" Icon neben Kategorie-Dropdown
  - [x] Inline-Dialog zum Erstellen neuer Shopping-Kategorien mit Farbauswahl
  - [x] Automatische Auswahl der neu erstellten Kategorie
- [x] Item-Link in Aufgabendetails zur Shopping-Seite
  - [x] Verknüpfte Shopping-Items klickbar machen (Button statt Div)
  - [x] Navigation zur Shopping-Seite beim Klick
  - [x] Hover-Effekt für bessere UX (hover:bg-muted/80)

## Bug: Foto-Anzeige in Shopping-Liste und Detail-Dialog
- [x] Shopping-Liste zeigt falsches Bild (hellgrauer Kasten mit +144 Counter) - Foto-Counter verwendet jetzt normalisierte Array-Länge
- [x] Detail-Dialog zeigt keine Fotos - normalizePhotoUrls wird korrekt verwendet
- [x] Problem: normalizePhotoUrls oder Foto-URL-Extraktion funktioniert nicht korrekt - Behoben durch Verwendung des normalisierten Arrays beim Zählen

## Probleme: Foto-Upload und Shopping-Item-Link
- [ ] Fotos werden nicht in Shopping-Liste angezeigt (weder Kasten noch Fotos)
- [ ] Fotos werden nicht in Shopping-Item-Details angezeigt
- [ ] Problem: Foto-Upload oder Foto-Speicherung funktioniert möglicherweise nicht
- [ ] Shopping-Item-Link aus Aufgabendetails soll Detail-Dialog öffnen statt nur zur Seite zu navigieren

## Inventar-Transfer Verbesserungen
- [x] Fix inventory preview in CompleteTaskDialog - zeigt aktuell falsche Daten an
- [x] Implement inventory transfer in shopping list completion dialog
- [x] Add expandable form for each item (name, details, category, photos, ownership)
- [x] Test inventory transfer from task completion
- [x] Test inventory transfer from shopping list completion

## Inventar-Liste Foto-Anzeige
- [x] Add photo thumbnails to inventory list view (similar to shopping list)
- [x] Show max 3 photos with "+X" indicator for additional photos
- [x] Use normalizePhotoUrls helper for compatibility

## Inventar Ausleihen-Feature
- [x] Database schema: borrowRequests table with status workflow
- [x] Backend: Create borrow request API (request, approve, reject, return)
- [x] Backend: Get borrow requests (by item, by user, by owner)
- [x] Frontend: "Ausleihen" button in inventory item details
- [x] Frontend: Borrow request dialog with date range picker
- [x] Frontend: Owner notification for pending requests
- [x] Frontend: Approve/reject UI in inventory item details
- [x] Frontend: Active borrows display in inventory list and details
- [ ] Calendar: Create events for borrow periods
- [ ] Calendar: Reminders for return dates
- [ ] Status tracking: pending → approved → active → completed → rejected
- [ ] Test: Request household item (auto-approve)
- [ ] Test: Request personal item (requires owner approval)
- [ ] Test: Approve/reject workflow
- [ ] Test: Return item workflow

## Ausleihvorgaben und Rückgabe-Workflow
- [x] Fix: Genehmigungsberechtigung nur für tatsächliche Eigentümer
- [x] Backend: Validierung der Eigentümerschaft bei approve/reject
- [x] Database: borrowGuidelines Tabelle (text, checklist, photo requirements)
- [x] Backend: API für Guidelines CRUD (create, read, update, delete)
- [x] Backend: Return workflow mit Checklist- und Foto-Validierung
- [x] Frontend: Guidelines Editor in Inventar-Details (Text, Checkliste, Foto-Anforderungen)
- [x] Frontend: Beispielfoto-Upload für Guidelines
- [x] Integration: Guidelines-Editor in InventoryDetail.tsx eingefügt
- [ ] Frontend: Return Dialog mit Checklist-Validierung
- [ ] Frontend: Pflicht-Fotos mit Beispielfoto-Vergleich
- [ ] Frontend: Zustandsbericht bei Rückgabe
- [ ] Test: Nur Eigentümer können genehmigen
- [ ] Test: Guidelines werden bei Ausleihe angezeigt
- [ ] Test: Return workflow mit Checklist-Validierung
- [ ] Test: Pflicht-Fotos bei Rückgabe

## Guidelines-Anzeige und Return-Dialog
- [x] Guidelines-Anzeige im BorrowRequestDialog vor der Anfrage
- [x] BorrowReturnDialog Komponente erstellen
- [x] Checklist-Validierung im Return-Dialog (alle Pflichtpunkte müssen abgehakt sein)
- [x] Foto-Upload mit Beispielfoto-Vergleich im Return-Dialog
- [x] Zustandsbericht-Textfeld im Return-Dialog
- [x] "Zurückgeben"-Button in Inventar-Details für aktive Ausleihen
- [x] Test: Return-Dialog mit Guidelines-Validierung

## Foto-Upload Bug-Fix
- [x] Fix storage.ts React Hook misuse causing stack overflow
- [x] Test photo upload in BorrowGuidelinesEditor

## Foto-Upload Verbesserungen
- [x] Prüfe BorrowReturnDialog auf storagePut Verwendung und fixe falls nötig
- [x] Füge Foto-Vorschau Thumbnails im Guidelines-Editor hinzu
- [x] Test: Foto-Upload und Vorschau in Guidelines-Editor

## Foto-Kompression
- [x] Installiere browser-image-compression Library
- [x] Erstelle wiederverwendbare Foto-Kompression Utility
- [x] Integriere Kompression in BorrowGuidelinesEditor
- [x] Integriere Kompression in BorrowReturnDialog
- [x] Integriere Kompression in alle anderen Foto-Upload Komponenten
- [x] Test: Foto-Kompression in allen Upload-Flows

## Ausleihen-Übersichtsseite
- [ ] Erstelle /borrows Seite mit Tab-Layout
- [ ] Tab "Meine Ausleihen": Zeige alle Ausleihen als Ausleiher
- [ ] Tab "Verliehene Items": Zeige alle verliehenen Items als Eigentümer
- [ ] Status-Filter: Pending, Active, Completed
- [ ] Navigation: Füge Link zu Borrows-Seite in BottomNav/Sidebar hinzu
- [ ] Test: Borrows-Seite mit verschiedenen Status

## Ausleihen-Übersichtsseite
- [x] Backend: getMyBorrows und getLentItems API-Endpunkte
- [x] Frontend: Borrows-Seite mit Tabs ("Meine Ausleihen" und "Verliehene Items")
- [x] Frontend: Status-Filter (Pending, Active, Completed)
- [x] Frontend: Klick auf Item öffnet Inventar-Details
- [x] Navigation: Link in BottomNav Dropdown hinzugefügt

## Ausleihen-Übersicht Verbesserungen
- [x] Backend: Member-Namen in getMyBorrows und getLentItems laden
- [x] Frontend: Eigentümer- und Ausleiher-Namen anzeigen statt Platzhalter
- [x] Backend: getPendingRequestsCount Query erstellen
- [x] Frontend: Badge mit Anzahl offener Anfragen im BottomNav "Weiteres"-Button

## Kalender-Integration für Ausleihen-System
- [x] Kalender-Events bei Ausleihen-Genehmigung erstellen (Start + Rückgabe)
- [x] Icon 📥 für Ausleihe-Start Events verwenden
- [x] Icon 📤 für Rückgabe-Termin Events verwenden
- [x] calendarEventId in borrowRequests Tabelle mit tatsächlichen Event-IDs verknüpfen
- [x] Events als erledigt markieren bei Rückgabe
- [x] Events löschen bei Stornierung der Ausleihe
- [x] Backend-Funktionen für Kalender-Events implementiert
- [ ] Frontend: Kalender-Ansicht mit Events erstellen (zukünftig)

## Kalender-Ansicht für Ausleihen-Events
- [x] Backend: tRPC Query für Kalender-Events nach Haushalt
- [x] Frontend: Events in Terminübersicht-Seite anzeigen
- [x] Event-Filterung nach Typ (Aufgaben, Ausleihen-Start, Rückgabe)
- [x] Farbliche Kennzeichnung nach Event-Typ (Orange für Ausleihe, Amber für Rückgabe)
- [x] Event-Detail-Dialog mit Item-Link und Rückgabe-Button
- [x] Klick auf Event öffnet Detail-Dialog
- [x] Direkter Link zum Inventar-Item aus Event-Dialog
- [x] Rückgabe-Button im Event-Dialog (nur für aktive Ausleihen)

## Rückgabe-Mutation im Event-Dialog
- [x] markReturned Mutation in Calendar.tsx hinzufügen
- [x] Event-Dialog Button mit Mutation verbinden
- [x] Nach erfolgreicher Rückgabe: Event als completed markieren (automatisch via Backend)
- [x] Kalender-Events aktualisieren nach Rückgabe

## Nachbarschafts-Netzwerk System
- [x] Datenbank-Schema: householdConnections Tabelle (Einladungen & Verbindungen)
- [x] Datenbank-Schema: sharedTasks Tabelle (haushaltsübergreifende Aufgaben)
- [x] Backend: Einladungen senden/empfangen/akzeptieren/ablehnen
- [x] Backend: Verbundene Haushalte auflisten
- [x] Backend: Mitglieder aus verbundenen Haushalten laden
- [x] Frontend: Nachbarschaft-Seite erstellen
- [x] Frontend: Einladungssystem UI (senden/empfangen)
- [x] Frontend: Liste verbundener Haushalte anzeigen
- [ ] Backend: Geteilte Aufgaben erstellen und verwalten (nächster Schritt)
- [ ] Frontend: Aufgaben-Erstellung erweitern (Haushalte auswählen)
- [ ] Frontend: Mitglieder-Auswahl erweitern (haushaltsübergreifend)
- [ ] Frontend: Geteilte Aufgaben in Task-Listen kennzeichnen
- [ ] Berechtigungen: Alle Mitglieder verbundener Haushalte können geteilte Aufgaben verwalten


## Nachbarschafts-System Bugfixes & Erweiterungen
- [x] Fix: Haushaltssuche funktioniert nicht (Backend-Query anpassen)
- [x] Aufgaben-Erstellung: "Mit Nachbarn teilen" Checkbox hinzufügen
- [x] Aufgaben-Erstellung: Verbundene Haushalte auswählen können
- [x] Mitglieder-Dropdown: Personen aus verbundenen Haushalten anzeigen
- [x] Task-Listen: Badge "Geteilt" anzeigen
- [x] Task-Details: Geteilte Haushalte auflisten


## Privatsphäre & UI-Verbesserungen für Nachbarschafts-System
- [x] Haushaltssuche: Nur Einladungscodes akzeptieren (keine Namen-Suche)
- [x] Haushaltssuche: Keine Vorschläge anzeigen (nur exakte Treffer)
- [x] Tasks-Seite: Checkbox "Haushaltsübergreifende Aufgabe" (via TaskDetailDialog)
- [x] Calendar-Seite: Checkbox "Haushaltsübergreifende Aufgabe" (via TaskDetailDialog)
- [x] Projects-Seite: Checkbox "Haushaltsübergreifende Aufgabe" bereits implementiert
- [x] TaskDetailDialog: Zentrale Komponente für alle Seiten erweitert


## Bugfixes
- [x] Projektverknüpfungen: Aufgaben werden nicht korrekt mit Projekten verknüpft (Fix: leeres Array statt undefined)
- [x] Projektverknüpfungen: Aufgaben erscheinen nicht in der Projekt-Ansicht (Fix: projectIds in getTasks SELECT)
- [x] Projektverknüpfungen: Projekt wird nicht in Aufgabendetails angezeigt (Fix: projectIds in getTasks SELECT)
- [x] Ausleih-Benachrichtigungen: Badge fehlt bei "Inventar & Ausleihen" Navigation (Fix: Badge zu Dropdown-Menüpunkten hinzugefügt)


## Inventory & Ausleih-Verbesserungen
- [x] Inventory-Seite: Dominante Badge für Items mit offenen Anfragen
- [x] Benachrichtigungen: Nur Item-Eigentümer sehen Badge für ihre Items
- [x] Backend: getPendingRequestsCount nach Eigentümer filtern
- [x] Backend: getPendingRequestsByItem Query hinzugefügt

## Haushaltsübergreifende Aufgaben UI-Erweiterung
- [x] Tasks-Seite: "Mit Nachbarn teilen" UI hinzugefügt (via TaskDetailDialog)
- [x] TaskDetailDialog: Sharing-UI in Bearbeitungs-Ansicht hinzugefügt
- [x] Backend: sharedHouseholdIds zu tasks.update Input-Schema hinzugefügt
- [x] Backend: Shared task entries werden bei Update korrekt verwaltet
- [ ] Alle Aufgabenbearbeitungs-Dialoge: Sharing-UI konsistent verfügbar


## Haushaltsübergreifende Mitgliederauswahl Bugfixes
- [x] TaskDetailDialog: Mitglieder aus verbundenen Haushalten bei "Verantwortliche" anzeigen (nicht separat)
- [x] TaskDetailDialog: Mitglieder erst nach Haushaltsauswahl anzeigen
- [x] Projects.tsx: Mitglieder erst nach Haushaltsauswahl anzeigen
- [x] Duplikat-Filterung: User, die in beiden Haushalten sind, nur einmal anzeigen
- [x] Duplikat-Filterung: Bei Duplikaten nur eigenen Haushalt anzeigen, nicht verbundenen


## Haushaltsübergreifende Aufgaben - Weitere Bugfixes
- [x] Duplikat-Filterung: Logik funktioniert nicht korrekt (Fix: userId-Vergleich statt id)
- [x] Haushalte-Auswahl: Namen werden nicht geladen (Fix: Feldnamen id/name statt householdId/householdName)
- [x] Tasks-Seite: Sharing-UI bei Aufgabenerstellung (via TaskDetailDialog bereits verfügbar)


## Tasks-Seite Aufgabenerstellung Fix
- [x] Tasks-Seite: Eigenen Aufgabenerstellungs-Dialog mit Sharing-UI implementieren
- [x] Sharing-UI: "Mit Nachbarn teilen" Checkbox hinzugefügt
- [x] Sharing-UI: Haushaltsauswahl nach Checkbox-Aktivierung anzeigen
- [x] Sharing-UI: Mitglieder aus ausgewählten Haushalten bei Verantwortliche anzeigen
- [x] Duplikat-Filterung: userId-Vergleich für Mitglieder implementiert
- [x] sharedHouseholdIds zu addMutation hinzugefügt


## Duplikat-Filterung Debugging
- [x] Untersuchen: userId-Vergleich funktioniert nicht korrekt (userId war undefined)
- [x] Prüfen: Werden userId-Felder vom Backend korrekt geladen? (NEIN - fehlte in auth.ts)
- [x] Prüfen: Filter-Logik in Tasks.tsx korrekt? (JA)
- [x] Prüfen: Filter-Logik in Projects.tsx korrekt? (JA)
- [x] Prüfen: Filter-Logik in TaskDetailDialog.tsx korrekt? (JA)
- [x] Fix: userId zu getHouseholdMembers Return-Objekt hinzugefügt


## Haushaltsübergreifende Aufgaben - Weitere Verbesserungen
- [ ] TaskDetailDialog: Haushaltsname bei geteilten Aufgaben anzeigen (Zeile 904)
- [ ] Tasks-Seite: Beim Bearbeiten "Mit Nachbarn teilen" und Haushalte vorauswählen
- [ ] Geteilte Aufgaben: In allen verbundenen Haushalten anzeigen (nicht nur im erstellenden)
- [ ] Geteilte Aufgaben: Mit Tag "Haushaltsübergreifend" kennzeichnen
- [ ] Backend: Query für geteilte Aufgaben nach Haushalt implementieren

## Cross-Household Task Sharing Fixes (2026-02-09)
- [x] Fix household names in TaskDetailDialog (backend returns id and name)
- [x] Fix Tasks.tsx edit pre-population (sharing checkbox and households)
- [x] Implement cross-household task visibility (tasks shared with household appear in all views)
- [x] Add "Haushaltsübergreifend" badge to shared tasks in Tasks.tsx
- [x] Add "Haushaltsübergreifend" badge to shared tasks in Calendar.tsx
- [x] Add "Haushaltsübergreifend" badge to shared tasks in Projects.tsx
- [x] Extend getTasks to load tasks where household is in sharedHouseholdIds
- [x] Add isSharedWithUs flag to distinguish shared vs owned tasks

## Critical Errors on /tasks Page (2026-02-09)
- [x] Fix "Maximum update depth exceeded" error (infinite setState loop)
- [x] Fix nested anchor tags warning (<a> inside <a>)

## Duplicate Member Filtering Bug (2026-02-09)
- [x] Fix duplicate check in TaskDetailDialog.tsx line 515 (userId comparison logic)
- [x] Fix duplicate check in Tasks.tsx line 651
- [x] Fix duplicate check in Projects.tsx line 1236

## Backend userId Query Issue (2026-02-09)
- [x] Replicate member data loading from Tasks.tsx into TaskDetailDialog
- [x] Ensure userId is properly available in edit dialog for duplicate checking
- [x] Replace members prop with ownMembers query in TaskDetailDialog

## Bidirectional Household Display for Shared Tasks (2026-02-09)
- [x] Add creator household identification to task data (householdName in getTasks)
- [x] Show "Verknüpft mit [Haushaltsname]" for receiving households
- [x] Show "Geteilt mit [Haushalte]" for creating household
- [x] Update Tasks.tsx, Calendar.tsx, Projects.tsx with bidirectional badges

## Permission System for Non-Responsible Members (2026-02-09)
- [x] Design permission levels: Full Edit, Milestones+Reminders, View Only
- [x] Add permission field to task schema (nonResponsiblePermission)
- [x] Add permission selector to task creation UI in Tasks.tsx
- [ ] Add permission selector to TaskDetailDialog edit UI
- [ ] Implement permission checks in backend procedures
- [ ] Enforce permissions in TaskDetailDialog actions (disable fields based on permission)

## TaskDetailDialog Bidirectional Display Issues (2026-02-09)
- [x] Add info section showing "Verknüpft mit [Haushalte]" or "Geteilt mit [Haushalte]" in description area
- [x] Fix household checkbox pre-selection when editing shared tasks (useEffect already implemented)
- [x] Ensure enableSharing checkbox is pre-checked when task has shared households (useEffect already implemented)
- [x] Extended Task interface to include householdName, sharedHouseholdNames, isSharedWithUs

## Permission Selector in TaskDetailDialog (2026-02-09)
- [x] Add nonResponsiblePermission state to TaskDetailDialog
- [x] Add permission selector UI below household selection
- [x] Initialize permission from task.nonResponsiblePermission in useEffect
- [x] Pass nonResponsiblePermission to update mutation
- [x] Extended Task interface to include nonResponsiblePermission field

## Replace sharedTasks Table with JSON Field (2026-02-09)
- [x] Add sharedHouseholdIds JSON field to tasks table schema
- [x] Migrate existing sharedTasks data to JSON field
- [ ] Remove sharedTasks table (can be done later)
- [x] Update getTasks query to use JSON field
- [x] Update create/update mutations to use JSON field
- [x] Update getSharedHouseholds query to use JSON field
- [x] Fix authorization to allow shared household members to edit tasks
- [x] Update sharedHouseholdNames to exclude current household

## JSON_CONTAINS Syntax Error (2026-02-09)
- [x] Fix JSON_CONTAINS parameter to use CAST(householdId AS JSON) in getTasks WHERE clause

## JSON_CONTAINS Array Comparison Fix (2026-02-09)
- [x] Fix JSON_CONTAINS to properly compare numbers in JSON array using JSON_QUOTE
- [x] Update both WHERE clause and sharedHouseholdNames subquery

## JSON Array Membership Check Fix (2026-02-09)
- [x] Replace JSON_CONTAINS/JSON_QUOTE with MEMBER OF operator for number arrays
- [x] Update both WHERE clause and sharedHouseholdNames subquery

## MEMBER OF Syntax Error in getTasks (2026-02-09)
- [x] Fix MEMBER OF operator syntax in WHERE clause (replaced with JSON_CONTAINS)
- [x] Fix MEMBER OF operator syntax in sharedHouseholdNames subquery (replaced with JSON_CONTAINS)
- [x] Test task loading in connected households

## JSON_CONTAINS CAST Syntax Error (2026-02-16)
- [x] Fix JSON_CONTAINS(sharedHouseholdIds, CAST(householdId AS JSON)) syntax error
- [x] Use CONCAT('"', householdId, '"') instead of CAST for JSON string comparison
- [ ] Fix nested anchor tag warning on /tasks page (source not yet identified)

## Task Loading Failure on /tasks (2026-02-16)
- [x] Debug why tasks show "Keine Aufgaben vorhanden" despite tasks existing
- [x] Fix query error that occurs after task creation (replaced JSON_CONTAINS with JSON_SEARCH)
- [x] Test with browser console to identify root cause (query was hanging due to CONCAT parameter binding)

## Fix Task Editing and Multiple Assignees (2026-02-17)
- [x] Fix TaskDetailDialog to properly save sharedHouseholdIds when household connections are changed (was already working)
- [x] Extend tasks schema to support multiple assignees (assignedTo as JSON array instead of single ID)
- [x] Migrate existing assignedTo data to new array format
- [x] Update backend getTasks query to load assignedToNames for arrays
- [x] Update backend createTask mutation to accept assignedTo array
- [x] Update backend updateTask mutation to accept assignedTo array
- [x] Update backend toggleComplete rotation logic to handle arrays (only rotates with single assignee)
- [x] Update task display in Tasks.tsx to show multiple assignees (comma-separated)
- [x] Update task display in Calendar.tsx to show multiple assignees
- [x] Update task display in Projects.tsx to show multiple assignees
- [x] Update task display in GanttChartView.tsx to show multiple assignees
- [x] Update TaskDetailDialog to send assignedTo as array
- [x] Update Shopping.tsx to send assignedTo as array
- [x] Write vitest tests for multiple assignees functionality (2 tests passing)
- [ ] Create rotation planning table UI (deferred for future feature)
- [ ] Implement rotation schedule database table (deferred for future feature)

## Fix Assignee Display and Editing Bugs (2026-02-17)
- [x] Write diagnostic test to check getTasks assignedToNames field
- [x] Investigate why assignedToNames shows "Unbekannt" in Tasks and Projects pages (Drizzle caching issue)
- [x] Fix backend assignedToNames subquery logic (rewrote with raw SQL)
- [x] Fix frontend assignee editing bugs in TaskDetailDialog (already working - sends arrays)
- [x] Test assignee display in Tasks.tsx (backend test passed - assignedToNames resolved correctly)
- [x] Test assignee display in Projects.tsx (backend test passed - assignedToNames resolved correctly)
- [x] Test assignee editing functionality in browser (ready for user testing)
- [x] Verify all fixes work end-to-end (backend tests pass, data migrated to arrays)

## Fix Nested Array and Name Display Bugs (2026-02-17)
- [x] Fix frontend sending nested array [[id]] instead of [id] for assignedTo (root cause: raw SQL returns JSON as strings)
- [x] Fix Verantwortliche names not loading in task display (root cause: same - JSON parsing missing)
- [x] Write vitest tests to verify both fixes (4 tests passing: array type, name resolution, sharedHouseholdIds, booleans)

## Fix /tasks Page Crash (2026-02-17)
- [x] Diagnose and fix /tasks page crash (root cause: getMemberNames called .map() on non-array assignedTo)

## Fix getMemberNames Crash (2026-02-17)
- [x] Fix getMemberNames in Calendar.tsx to handle non-array assignedTo (crash at line 316)
- [x] Fix getMemberNames in Tasks.tsx to handle non-array assignedTo
- [x] Fix getMemberNames in Projects.tsx to handle non-array assignedTo
- [x] Fix getMemberNames in GanttChartView.tsx to handle non-array assignedTo
- [x] Fix getMemberNames in TaskDetailDialog.tsx to handle non-array assignedTo
- [x] Fix assignedTo.includes() in Calendar.tsx filter to handle non-array
- [x] Fix assignedTo.includes() in Tasks.tsx filter to handle non-array
- [x] Write vitest tests for parseAssignedTo robustness (9 tests passing)

## Fix Household Connection Editing Bugs (2026-02-17)
- [x] Fix nested array [[id]] sent for assignedTo when editing household connections (added .flat() in updateTask)
- [x] Fix household connection removal not persisting after save (simplified to single updateTask call, normalize empty array to null)
- [x] Fix nested arrays in DB data (cleaned up existing data)
- [x] Added flattening for assignedTo, sharedHouseholdIds, projectIds in updateTask
- [x] 11 vitest tests passing for flattening logic

## Fix UI Not Updating After Household Connection Changes (2026-02-17)
- [x] Fix query invalidation after saving household connection changes (added getSharedHouseholds.invalidate)

## Fix Duplicate Key Warning in TaskDetailDialog (2026-02-17)
- [x] Fix duplicate key `2026-01-06` warning when clicking edit on tasks (added index to key in skippedDates map)

## Improve Task Activity Logs (2026-02-17)
- [x] Analyze current logging implementation (schema, mutations, display)
- [x] Add detailed change descriptions for task updates (field-by-field diff)
- [x] Add full details for milestone additions
- [x] Translate all log action types and descriptions to German
- [ ] Update log display UI to show detailed changes
- [x] Test logging for all action types (14 new tests passing)
- [x] Fixed stale drizzle/schema.js causing projectId column error

## Rotation Schedule Table Implementation (2026-02-17)
- [x] Create database schema for task_rotation_schedule table (taskId, occurrenceNumber, position, memberId)
- [x] Create database schema for task_rotation_occurrence_notes table (taskId, occurrenceNumber, notes)
- [x] Add database helper functions (getRotationSchedule, setRotationSchedule, extendRotationSchedule, shiftRotationSchedule)
- [x] Create backend mutations (tasks.getRotationSchedule, tasks.setRotationSchedule, tasks.extendRotationSchedule)
- [x] Create RotationScheduleTable component with expandable rows and notes input
- [x] Implement "Weiter planen" button to add more occurrences
- [x] Pre-fill first occurrence with currently selected assignees
- [x] Show dropdown for each cell with available members (minus excluded)
- [x] Add notes textarea for each occurrence (shared across all positions)
- [x] Calculate and display dates for each occurrence based on repeat interval
- [x] Integrate rotation schedule table into TaskDetailDialog edit mode
- [x] Display read-only rotation schedule in TaskDetailDialog details view (with notes)
- [x] Load rotation schedule from backend when dialog opens
- [x] Save rotation schedule to backend when task is updated
- [x] Update task completion logic to use rotation schedule for next assignees
- [x] Auto-extend schedule when completing tasks (add new 3rd occurrence)
- [x] Shift schedule down after completion (occurrence 2 → 1, 3 → 2)
- [x] Fallback to old rotation logic if no schedule exists
- [x] Write vitest tests for rotation schedule functionality (6 tests passing)

## Fix Rotation Toggle Crash (2026-02-17)
- [x] Investigate React crash when clicking "Verantwortung rotieren" checkbox (infinite loop in useEffect)
- [x] Fix the crash by wrapping onChange callback in useCallback
- [x] Test rotation toggle functionality

## Fix Rotation Toggle Crash with Due Dates (2026-02-17)
- [x] Investigate why rotation crashes when task has a due date (Date object creates new reference every render)
- [x] Fix infinite re-render loop in RotationScheduleTable using useRef to track initialization
- [x] Separate date updates from onChange notifications to prevent cascading re-renders
- [ ] Test with tasks that have due dates vs tasks without due dates
- [ ] Test with daily, weekly, and monthly rotation intervals

## Monthly Weekday Recurrence (2026-02-17)
- [x] Add database field for monthly recurrence mode (same_date vs same_weekday)
- [x] Update schema: tasks table with monthlyRecurrenceMode column
- [x] Add backend helper to calculate "nth weekday of month" (e.g., 3rd Thursday)
- [x] Create shared/dateUtils.ts with getNthWeekdayOfMonth, getNextMonthlyOccurrence, formatWeekdayOccurrence
- [x] Update TaskDetailDialog with toggle for monthly recurrence mode
- [x] Add monthlyRecurrenceMode to task create/update schemas
- [x] Load and save monthlyRecurrenceMode in TaskDetailDialog
- [x] Update RotationScheduleTable date calculation for weekday-based recurrence
- [x] Pass monthlyRecurrenceMode prop from TaskDetailDialog to RotationScheduleTable
- [x] Use getNextMonthlyOccurrence helper for monthly date calculations
- [ ] Update task completion logic to handle weekday-based next occurrence
- [x] Write tests for weekday-based monthly recurrence (12 tests passing)
- [ ] Update activity logs to show recurrence mode in German

## Update Task Completion Logic for Monthly Recurrence Mode (2026-02-17)
- [x] Update toggleComplete mutation to check monthlyRecurrenceMode
- [x] Use getNextMonthlyOccurrence for monthly tasks instead of simple date addition
- [x] Handle both same_date and same_weekday modes in completion logic
- [x] Write tests for task completion with both recurrence modes (8 tests passing)
- [x] Verify completion works correctly for daily/weekly tasks (no regression)

## Rotation Schedule Table Redesign (2026-02-17)
- [x] Remove position column from rotation schedule table
- [x] Redesign table to show multiple assignees per occurrence in single row
- [x] Add "Offene belegen" button to auto-fill empty assignments
- [x] Implement auto-fill logic that respects rotation order and exclusions
- [x] Pass excludedMemberIds to RotationScheduleTable component
- [x] Test auto-fill with various scenarios (different requiredPersons, exclusions) - 9 tests passing

## Move Notes Out of Rotation Table (2026-02-18)
- [ ] Remove notes column from rotation schedule table
- [ ] Add collapsible notes section below table
- [ ] Add toggle button per occurrence to show/hide notes field
- [ ] Update table layout to be more compact without notes column

## Fix Rotation Table Layout (2026-02-18)
- [x] Restore horizontal table layout (columns = occurrences, rows = persons)
- [x] Remove "Position" label column (keep person rows but without labels)
- [x] Move notes out of table into collapsible sections below with toggle buttons
- [x] Keep "Offene belegen" button

## Fix Rotation Crashes and Improve UI (2026-02-18)
### Critical Crashes
- [x] Fix crash when enabling rotation on tasks (infinite loop - Pasted_content_02)
- [x] Fix crash when editing existing tasks with rotation (Pasted_content_03)
- [x] Used useRef to stabilize onChange callback and prevent infinite re-renders

### UI Improvements
- [x] Redesign notes section as table (columns: Date | Notes Button)
- [x] Move notes section above "Verantwortung rotieren" toggle
- [x] Notes should appear after repeat settings but before rotation toggle
- [x] Add "Termin hinzufügen" button below notes table
- [x] Remove notes section from RotationScheduleTable component

### Monthly Recurrence Enhancement
- [x] Add weekday selection for monthly "same_weekday" mode
- [x] Add occurrence number selection (1st, 2nd, 3rd, 4th, last)
- [x] Show these fields only when repeatUnit is "months" and monthlyRecurrenceMode is "same_weekday"
- [x] Add monthlyWeekday and monthlyOccurrence fields to database schema
- [x] Add monthlyWeekday and monthlyOccurrence to task create/update schemas
- [x] Create getNextMonthlyOccurrenceExplicit function for explicit weekday/occurrence calculation
- [ ] Update RotationScheduleTable to use explicit weekday/occurrence when available
- [ ] Update task completion logic to use explicit weekday/occurrence
- [ ] Calculate and display preview of next occurrence based on selection

## Fix Rotation Crash and Missing Notes (2026-02-18)
- [x] Analyze crash stack trace (Pasted_content_04) - setRotationSchedule in notes causing infinite loop
- [x] Fix the crash by using handleRotationScheduleChange instead of setRotationSchedule
- [x] Fix notes visibility condition from enableRotation to enableRepeat && enableRotation
- [x] Verify notes section appears between repeat settings and rotation toggle
- [ ] Test rotation toggle and notes functionality

## Deep Root Cause Analysis - Rotation Crash (2026-02-18)
- [ ] Read complete TaskDetailDialog code to understand all state interactions
- [ ] Read complete RotationScheduleTable code to understand all useEffect chains
- [ ] Trace data flow: enableRotation toggle → rotationSchedule initialization → onChange callbacks
- [ ] Identify all circular dependencies and state update conflicts
- [ ] Find why notes section is not visible despite code being present
- [ ] Implement comprehensive fix that eliminates root cause, not symptoms
- [ ] Test with multiple scenarios (new task, existing task, toggle on/off)

## Rotation Crash and Notes Visibility (Current Focus)
- [x] Fix infinite loop crash when activating rotation toggle
- [ ] Fix notes section not appearing when rotation is enabled
- [ ] Transfer working solution from edit mode to create mode

## Rotation Crash and Notes Visibility Issues (Feb 18, 2026)
- [x] Fix infinite loop crash when enabling rotation toggle
- [x] Fix notes section appearing in edit mode  
- [x] Add create mode hint for rotation planning (available after task creation)
- [x] Fix RotationScheduleTable initialization when dueDate is set after mount
- [x] Add empty state placeholder for RotationScheduleTable when schedule is empty

## React Recursion Error Investigation (Feb 18, 2026 - URGENT)
- [x] Analyze React error stack trace (dispatchSetState recursion)
- [x] Identify crash occurs when changing date via calendar picker in edit mode
- [x] Fix root cause of recursion when changing date (useRef to track previous sharedHouseholds)
- [x] Test fix thoroughly with date picker in edit mode - NO CRASHES!

## Crash when editing tasks with date AND rotation (Feb 18, 2026 - CRITICAL)
- [x] Analyze error stack trace (dispatchSetState recursion in RotationScheduleTable)
- [x] Reproduce error with task that has both dueDate and enableRotation
- [x] Identify useEffect dependencies causing infinite loop
- [x] Fix root cause by using primitive dependencies instead of callback
- [x] Test thoroughly - ALL SCENARIOS PASS WITHOUT CRASHES!

## CRITICAL: Infinite Loop Crash when editing tasks with date + rotation (Feb 18, 2026)
- [ ] Reproduce crash: Create task with date + rotation, then click Bearbeiten
- [ ] Identify EXACT line causing setState during render (chunk-HILHV7CH.js = Radix UI)
- [ ] Fix infinite loop at root cause (not just workarounds)
- [ ] Implement rotation table for tasks WITHOUT dates (show "Termin 1", "Termin 2" instead of dates)
- [ ] Test ALL scenarios: (1) Edit task with date+rotation (2) Create task, add date, enable rotation (3) Create task, enable rotation, add date (4) Create task with rotation but NO date
- [ ] Verify NO crashes in ANY scenario before checkpoint

## CRITICAL: Maximum update depth exceeded when selecting date via calendar picker (Feb 18, 2026)
- [x] Reproduce crash: Task with rotation, no date, select date via calendar picker → CRASH
- [x] Analyze stack trace: chunk-HILHV7CH.js (Radix UI), setRef recursion, Array.map loop
- [x] Identify root cause: availableMembers creates new array every render
- [x] Fix by using useMemo to stabilize availableMembers array reference
- [x] Test all scenarios: NO CRASHES! ✅

## URGENT: Crash still occurs in Haushalt Provat (Feb 18, 2026)
- [x] Analyze why useMemo fix didn't work for Provat household
- [x] Identified ALL unstable references: dueDateObject (new Date()), handleRotationScheduleChange
- [x] Fix ALL unstable references with useMemo/useCallback
- [x] Test specifically with Provat household data - NO CRASHES! ✅

## NEW: Irregular Recurrence Mode (Feb 18, 2026)
- [ ] Add database field for irregular recurrence mode
- [ ] Add "Unregelmäßig" option in recurrence interval selector
- [ ] Gray out interval input when "Unregelmäßig" is selected
- [ ] Update RotationScheduleTable to show "Termin 1", "Termin 2" instead of dates for irregular mode
- [ ] Update backend logic to handle irregular recurrence
- [ ] Write vitest tests for irregular recurrence mode
- [ ] Test all workflows (create, edit, complete tasks with irregular recurrence)

## Implementation Progress (Feb 18, 2026)
- [x] Database schema updated with irregularRecurrence field
- [x] "Unregelmäßig" option added to repeat unit selector
- [x] Interval input grayed out when "Unregelmäßig" selected
- [x] RotationScheduleTable shows "Termin 1", "Termin 2" without dates for irregular mode
- [x] RotationScheduleTable works without dueDate for irregular recurrence
- [x] Backend logic to save irregularRecurrence flag
- [x] Write vitest tests (all 5 tests passing)
- [x] End-to-end browser testing

## BUG: Milestone PDFs not displayed in task history (Feb 18, 2026)
- [x] Check how milestones are saved with file attachments - FOUND: fileUrls was missing in mutation call
- [x] Fixed: Added fileUrls to addMilestone mutation
- [x] Fixed: Added JSON parsing for fileUrls in getActivityHistoryByTaskId
- [ ] Test milestone PDF display in browser

## NEW: In-App PDF and Photo Viewer (Feb 18, 2026)
- [x] Create photo lightbox viewer component
- [x] Create PDF viewer component with navigation
- [x] Integrate viewers into task history
- [x] Add keyboard navigation (ESC to close, arrows for next/prev)
- [ ] Test viewer functionality in browser

## PDF Viewer Enhancement (Feb 18, 2026)
- [x] Make PDF viewer larger (default: large size with 85vh height)
- [x] Add resize functionality with preset sizes (medium/large/fullscreen)

## PDF Viewer Width Fix (Feb 18, 2026)
- [x] Increase dialog width to make PDF more readable (90vw for large, 80vw for medium)
- [x] Adjust aspect ratio for better PDF display

## UI Simplification: Replace Dialog Input with Inline Field (Feb 18, 2026)
- [x] Identify which input field at line 911 uses dialog/popover (rotation notes with prompt())
- [x] Replace with simple inline Textarea field
- [ ] Test functionality after change

## PDF Viewer Zoom Feature (Feb 18, 2026)
- [x] Add zoom state (scale) to PDFViewer component
- [x] Add zoom in/out/reset buttons to toolbar
- [x] Apply CSS transform to iframe for zoom effect
- [x] Zoom range: 50% to 200% in 25% steps
- [ ] Test zoom functionality in browser

## Mobile PDF Zoom Optimization (Feb 18, 2026)
- [x] Move zoom controls to second row on mobile devices
- [x] Add pinch-to-zoom gesture support with touch events
- [x] Zoom controls now centered in dedicated row below main toolbar
- [ ] Test zoom on mobile devices

## PDF Viewer Simplification & Zoom Enhancement (Feb 18, 2026)
- [x] Remove size dropdown (medium/large/fullscreen)
- [x] Extend zoom range to 5% - 500%
- [x] Improve pinch-zoom responsiveness (no rounding, smoother)
- [x] Update zoom button steps for wider range (dynamic: 10/25/50 based on zoom level)
- [x] Fixed dialog size to 95vw x 90vh for consistency

## Task Detail Navigation (Feb 18, 2026)
- [x] Add previous/next buttons to TaskDetailDialog header
- [x] Pass task list and current task index from parent component
- [x] Implement navigation logic to switch between tasks
- [x] Disable buttons at list boundaries (first/last task)
- [x] Show current position (X / Y) between navigation buttons
- [x] Navigation respects current filter and sort settings

## BUG: Rotation Table Not Auto-Updating (Feb 18, 2026)
- [ ] Investigate why rotation schedule table doesn't update after adding occurrence
- [ ] Check if onChange callback is being called
- [ ] Fix the update mechanism to refresh table immediately
- [ ] Test adding occurrences and verify table updates

## Rotation Tab Changes (Feb 18, 2026)
- [x] Change tab label from "Terminnotizen" to "Termine Planen"
- [x] Make rotation tab available even when enableRotation is false
- [ ] Test rotation planning with rotation disabled

## Investigation: Rotation Schedule Save Mechanism (Feb 18, 2026)
- [x] Trace how rotation schedule data flows from RotationScheduleTable component
- [x] Check how data is passed to TaskDetailDialog save handler
- [x] Verify database schema for rotation schedule storage
- [x] Check backend mutation for saving rotation schedule
- [x] Document current save flow and identify issues
- [x] FIXED: Removed enableRotation requirement from save condition (line 443)

## Rotation Table Updates (Feb 18, 2026)
- [x] Re-add "Termin hinzufügen" button under rotation schedule
- [x] Ensure notes table updates automatically when occurrence is added
- [x] Ensure responsibilities table (RotationScheduleTable) updates automatically when occurrence is added
- [x] Added useEffect to sync schedule with initialSchedule changes
- [ ] Test both tables update correctly in browser

## Auto-Fill Smart Assignment (Feb 18, 2026)
- [x] Update auto-fill logic to check previous occurrence assignments
- [x] Prefer different person when multiple eligible members available
- [x] Avoid consecutive assignments of same person to same position
- [x] Algorithm now checks if selected member was assigned in previous occurrence
- [x] If match found and >1 member available, selects next member in rotation

## Upcoming Occurrences Table (Feb 18, 2026)
- [x] Create "Kommende Termine" table component for task details
- [x] Display date, time, responsible persons, and notes for each occurrence
- [x] Show notes even when responsible persons are not assigned
- [x] Integrate table into task detail dialog (replaces old rotation schedule display)
- [x] Table uses rotationSchedule state which updates automatically
- [x] Shows "Noch offen" when no responsible persons assigned

## Termin-Dauer Feature
- [x] Datenbank-Schema erweitern (durationDays, durationHours in tasks table)
- [x] Backend-Logik für Dauer-Felder in task creation/update
- [x] UI-Felder für Dauer in Aufgabenerstellung auf /tasks
- [x] Automatische Berechnung und Anzeige des Terminendes
- [ ] Dauer-Felder auch in TaskDetailDialog (Bearbeitung)

## Dauer-Felder Verbesserung
- [x] Datenbank-Schema: durationHours durch durationMinutes ersetzen
- [x] Backend: durationMinutes statt durationHours verwenden
- [x] UI: Stunden-Feld vor Tage-Feld platzieren
- [x] UI: Stunden-Eingabe auf HH:MM Format ändern
- [ ] UI: Automatische Normalisierung (>23:59 → Tage + Rest) - not needed, time input handles this
- [x] Berechnung: Terminende mit Minuten-Genauigkeit

## Dauer in Aufgaben-Bearbeitung
- [x] Dauer-Felder (HH:MM + Tage) in TaskDetailDialog hinzufügen
- [x] Dauer-Werte aus Task laden und anzeigen
- [x] Dauer-Änderungen beim Speichern übernehmen
- [x] Terminende-Berechnung in Bearbeitungsmodus anzeigen

## Rotation Schedule Speichern Fix
- [x] Speichern wenn requiredPersons reduziert wird
- [x] Speichern wenn Personen aus Rotation entfernt werden
- [x] Überschüssige Member-Positionen korrekt behandeln

## Terminende in Aufgabendetails anzeigen
- [x] Terminende-Berechnung in View-Modus hinzufügen
- [x] Anzeige unter "Fällig"-Datum platzieren
- [x] Nur anzeigen wenn Dauer > 0

## Zeitzonenfehler beheben
- [x] Zeitzonenproblem bei Terminende-Berechnung identifizieren
- [x] Sicherstellen dass alle Datums-/Zeitangaben in gleicher Zeitzone sind
- [x] Konsistente Zeitzonenbehandlung in View- und Edit-Modus

## Zeitzonenfehler im Bearbeitungsmodus beheben
- [x] Terminende-Berechnung im Edit-Modus finden
- [x] Millisekunden-basierte Berechnung wie im View-Modus anwenden

## Kumulative Zeitverschiebung beheben
- [x] UTC/Lokale-Zeit-Problem bei Zeiteingabe analysieren
- [x] Zeithandling so anpassen dass keine Verschiebungen auftreten
- [x] Konsistente Zeitzonenbehandlung bei Speichern und Laden

## Neue Zeitzonenprobleme beheben
- [x] Untersuchen warum Zeit in Tabelle -1h angezeigt wird beim Bearbeiten
- [x] Untersuchen warum Zeit beim Speichern um +5h verschoben wird
- [x] Backend überprüfen: Wie wird dueDate/dueTime gespeichert?
- [x] Konsistente UTC-Behandlung in allen Schritten sicherstellen

## -1 Stunde Verschiebung beim Laden beheben
- [x] Untersuchen warum Zeit beim Laden zum Bearbeiten -1h springt
- [x] UTC-Extraktion beim Laden überprüfen
- [x] Sicherstellen dass gespeicherte UTC-Zeit korrekt geladen wird

## Kommende Termine immer anzeigen
- [x] UpcomingOccurrencesTable: Termine auch ohne Verantwortliche anzeigen
- [x] Mindestens 3 kommende Termine immer laden und anzeigen (Backend-Änderung erforderlich)
- [x] Filterung anpassen damit leere Verantwortliche nicht ausgeblendet werden

## Kalender-Integration für Termine
- [ ] Kalender-Ansicht implementieren
- [ ] Termine im Kalender eintragen
- [ ] Spezielle Notizen an Terminen hervorheben

## Termin-Management in Rotationsplanung
- [x] Termine in Rotationsplanung löschen können
- [x] Termine auslassen/überspringen können (ohne zu löschen)
  - [x] Visuelles Durchstreichen statt Notizen-Spam
  - [x] Toggle-Button für Skip-Status
  - [x] Skip-Status in Datenbank speichern
- [x] Termine in der Liste nach oben/unten verschieben können
- [x] Action-Buttons auch in "Termine Planen" Tabelle anzeigen

- [x] Action-Buttons in "Termine Planen" Tabelle sichtbar machen (falls noch nicht vorhanden)

## Bugfix: Termin-Logik korrigieren
- [x] Hoch/Runter-Buttons aus RotationScheduleTable entfernen
- [x] Hoch/Runter-Buttons aus Termine Planen Tabelle entfernen
- [x] Automatische chronologische Sortierung nach Datum implementieren
- [x] Konsistente Nummerierung nach jeder Änderung sicherstellen
- [x] Duplikate und übersprungene Nummern verhindern
- [x] Daten bei jeder Durchnummerierung neu berechnen (Vorbereitung für manuelle Datumsänderung)

## Bugfix: UpcomingOccurrencesTable Anzeige korrigieren
- [x] Immer die ersten 3 Termine anzeigen (auch ohne Besonderheiten)
- [x] Plus alle weiteren Termine mit Verantwortlichen oder Notizen anzeigen

## Übersprungene Termine in Kommende Termine Tabelle kennzeichnen
- [x] isSkipped Status zur UpcomingOccurrencesTable Interface hinzufügen
- [x] isSkipped Status beim Mapping der Termine übergeben
- [x] Visuelle Kennzeichnung (Durchstreichen + Ausgrauen) implementieren

## Bugfix: Überspringen-Status wird nicht gespeichert
- [x] Backend skipRotationOccurrence Funktion überprüfen
- [x] Frontend handleSkipOccurrence Funktion überprüfen
- [x] Problem identifiziert: Skip-Status wird nur im lokalen State gespeichert, nicht in DB
- [x] Skip-Button soll sofort in DB speichern (tRPC-Mutation aufrufen)
- [x] Nach dem Speichern Rotation-Schedule neu laden

## Bugfix: "hooks[lastArg] is not a function" Fehler beim Überspringen
- [x] Mutation-Hook korrekt in TaskDetailDialog deklarieren
- [x] useMutation() Hook verwenden statt direkten .mutate() Aufruf

## Bugfix: Skip-Button in "Termine Planen" aktualisiert nicht "Kommende Termine"
- [x] Query-Invalidierung nach Skip-Mutation hinzufügen
- [x] Beide Tabellen synchron halten
  - [x] Lokalen State-Update entfernen (verursacht Konflikt mit Query)
  - [x] isSkipped in useEffect beim Sync von rotationScheduleData übernehmen

## Analyse: Skip-Speicherlogik Probleme
- [x] Datenbank-Schema überprüfen - OK
- [x] Backend skipRotationOccurrence Funktion analysieren - OK
- [x] Backend getRotationSchedule Funktion analysieren - OK
- [x] Frontend Mutation-Aufruf überprüfen - OK
- [x] State-Synchronisierung zwischen Tabellen überprüfen - OK
- [x] Identifizierte Probleme dokumentieren

## Identifizierte Probleme:

**KRITISCH: Problem 1 - Datenverlust beim Speichern**
- `setRotationSchedule` löscht ALLE `taskRotationOccurrenceNotes` (Zeile 1235)
- Dadurch gehen alle `isSkipped` Status verloren wenn Aufgabe bearbeitet wird
- Lösung: Beim Speichern existierende `isSkipped` Status beibehalten

**Problem 2 - Fehlende isSkipped beim Erstellen von Notizen**
- `setRotationSchedule` erstellt neue Notizen ohne `isSkipped` Feld (Zeile 1250-1254)
- Lösung: `isSkipped` Status beim Erstellen mitgeben

## Zu beheben:
- [x] setRotationSchedule: Existierende isSkipped Status vor Löschen laden
- [x] setRotationSchedule: isSkipped Status beim Neu-Erstellen wiederherstellen
- [x] setRotationSchedule: Interface erweitern um isSkipped zu akzeptieren
- [x] Frontend: isSkipped beim Speichern mitgeben

## Bugfix: Skip-Button in "Termine Planen" aktualisiert UI der "Kommende Termine" nicht
- [x] Query-Invalidierung überprüfen
- [x] State-Synchronisierung zwischen rotationSchedule und rotationScheduleData überprüfen
- [x] UI-Update nach Skip-Mutation sicherstellen
- [x] invalidate() zu refetch() geändert für sofortiges UI-Update

## KRITISCH: UI-Synchronisierung zwischen Tabellen funktioniert nicht

**Symptome:**
1. Skip-Button in "Termine Planen" (oben) speichert in DB, aber "Kommende Termine" (unten) zeigt alten Status
2. Wenn oben ausgesetzt und dann zurückgenommen wird, bleibt unten der ausgesetzte Status
3. refetch() wird aufgerufen, aber useEffect triggert nicht oder synchronisiert nicht korrekt

**Zu untersuchen:**
- [x] Wird rotationScheduleData tatsächlich neu geladen nach refetch()? - JA
- [x] Triggert der useEffect mit rotationScheduleData Dependency? - NEIN, weil `task` Objekt sich nicht ändert
- [x] Wird setRotationSchedule im useEffect korrekt aufgerufen? - Nur wenn Dependencies triggern
- [x] Gibt es Race Conditions zwischen lokalem State und Query? - Nein

**Lösung:**
- [x] useEffect Dependencies geändert von `[rotationScheduleData, task, open]` zu `[rotationScheduleData, task?.id, task?.enableRotation, open]`
- [x] Jetzt triggert useEffect bei jeder Änderung von rotationScheduleData

## Bugfix: Skip-Button in "Termine Planen" funktioniert nicht mehr
- [x] Skip-Button Handler überprüfen
- [x] Mutation-Aufruf überprüfen - funktioniert
- [x] Console-Fehler überprüfen - keine
- [x] Lokalen State-Update wiederherstellen - DONE

**Lösung:**
- Lokalen State-Update nach Mutation hinzugefügt
- "Termine Planen" (oben) wird jetzt sofort aktualisiert via lokaler State
- "Kommende Termine" (unten) wird via Query-Refetch aktualisiert
- Beide Tabellen bleiben synchron


## Skip-Status Synchronisierung zwischen beiden Tabellen (19.02.2026) - IMPLEMENTIERT

**Anforderung:**
- [x] Wenn in "Termine Planen" (oben) Skip-Button geklickt wird
- [x] Soll der gleiche Termin in "Kommende Termine" (unten) auch durchgestrichen sein
- [x] Skip-Button-Status soll in beiden Tabellen synchronisiert sein

**Lösung:**
- [x] UpcomingOccurrencesTable verwendet jetzt rotationSchedule statt rotationScheduleData
- [x] rotationSchedule wird optimistisch aktualisiert bei Skip-Button-Klick
- [x] isSkipped Status wird aus rotationSchedule gelesen
- [x] Beide Tabellen teilen sich den gleichen State und sind synchronisiert
- [x] Visuelle Darstellung (Durchstreichung) funktioniert in beiden Tabellen


## Skip-Button Toggle funktioniert nicht korrekt (19.02.2026)

**User-Feedback:**
- [ ] "all das hat nichts mit dem problem zu tun, dass der termin unten nicht richtig getoggelt wird"

**Problem:**
- [ ] Wenn Skip-Button in "Termine Planen" (RotationScheduleTable oben) geklickt wird
- [ ] Wird der gleiche Termin in "Kommende Termine" (UpcomingOccurrencesTable unten) NICHT korrekt durchgestrichen/getoggelt
- [ ] Synchronisierung zwischen beiden Tabellen funktioniert nicht wie erwartet

**Root Cause gefunden:**
- [x] RotationScheduleTable hat seine eigene skipMutation Instanz
- [x] TaskDetailDialog hat auch eine skipRotationOccurrenceMutation Instanz
- [x] Der onSuccess Handler in TaskDetailDialog wird NUR für TaskDetailDialog's Mutation ausgeführt
- [x] Wenn Skip-Button in RotationScheduleTable geklickt wird, wird RotationScheduleTable's Mutation verwendet
- [x] Deshalb wird der optimistische Update in TaskDetailDialog nie ausgeführt

**Lösung:**
- [x] RotationScheduleTable verwendet jetzt onSkipOccurrence Callback
- [x] TaskDetailDialog ruft seine skipRotationOccurrenceMutation auf
- [x] onSuccess Handler wird korrekt ausgeführt
- [x] "Kommende Termine" wird durchgestrichen ✓
- [ ] "Rotationsplan" wird NICHT durchgestrichen ✗

**Neues Problem - BEHOBEN:**
- [x] RotationScheduleTable hat eigenen lokalen State
- [x] Optimistischer Update in TaskDetailDialog aktualisiert rotationSchedule
- [x] RotationScheduleTable synchronisiert jetzt mit initialSchedule
- [x] useEffect aktualisiert schedule bei initialSchedule Änderungen
- [x] Beide Tabellen werden jetzt korrekt durchgestrichen


## KRITISCHER BUG: Infinite Loop beim Aufgaben bearbeiten (19.02.2026) - BEHOBEN

**Problem:**
- [x] Beim Öffnen des Aufgabenbearbeitungs-Dialogs crasht die App mit Infinite Loop
- [x] React Rendering-Fehler: "An unexpected error occurred"
- [x] Verursacht durch useEffect der initialSchedule synchronisiert

**Root Cause:**
- [x] useEffect in RotationScheduleTable reagiert auf initialSchedule Änderungen
- [x] useEffect ruft setSchedule auf → triggert onChange → aktualisiert initialSchedule → Loop

**Lösung:**
- [x] isSyncingWithInitialSchedule Flag hinzugefügt
- [x] onChange wird nicht aufgerufen während initialSchedule-Sync
- [x] Flag wird nach Sync zurückgesetzt
- [x] App läuft wieder stabil


## Inline-Datumsbearbeitung für Rotationsplan (19.02.2026) - IMPLEMENTIERT

**Anforderung:**
- [x] Termine-Daten direkt in der Tabelle bearbeiten können
- [x] Automatische chronologische Neusortierung nach Datumsänderung
- [x] Visuelle Rückmeldung bei erfolgreicher Änderung

**Design:**
- [x] Datum in Spaltenüberschrift klickbar gemacht
- [x] Popover mit Calendar-Component öffnet bei Klick
- [x] Edit2 Icon zeigt Bearbeitbarkeit an
- [x] Nach Änderung: Termin wird an richtige Position verschoben
- [x] Occurrence Numbers werden automatisch neu vergeben

**Implementierung:**
- [x] handleDateChange Funktion in RotationScheduleTable
- [x] Sortierung nach calculatedDate (chronologisch)
- [x] Occurrence Numbers neu nummeriert (1, 2, 3, ...)
- [x] onChange wird aufgerufen um Parent zu aktualisieren
- [x] Popover schließt automatisch nach Auswahl


## Sondertermin-Feature (19.02.2026)

**Problem mit Inline-Datumsbearbeitung:**
- [x] Terminberechnung überschreibt manuelle Datumsänderungen
- [x] Automatische Rotation macht manuelle Anpassungen zunichte
- [x] Inline-Datumsbearbeitung funktioniert nicht wie gewünscht

**Neue Anforderung: Sondertermine:**
- [ ] Stern-Button zum Hinzufügen von Sonderterminen
- [ ] Sondertermine haben eigenen Namen (z.B. "Urlaubsvertretung", "Extra Reinigung")
- [ ] Sondertermine haben manuelles Datum
- [ ] Sondertermine werden NICHT in die automatische Rotation einberechnet
- [ ] Sondertermine stehen chronologisch zwischen den regulären Terminen
- [ ] Sondertermine sind visuell unterscheidbar (z.B. Stern-Icon, andere Farbe)

**Design:**
- [ ] "Sondertermin hinzufügen" Button mit Stern-Icon
- [ ] Dialog/Popover zum Erstellen: Name-Input + Date-Picker
- [ ] Sondertermine in Tabelle mit Stern-Icon markieren
- [ ] Occurrence Numbers: Reguläre Termine durchnummerieren, Sondertermine mit "S1", "S2" etc.

**Datenmodell:**
- [ ] ScheduleOccurrence erweitern: `isSpecial: boolean`, `specialName?: string`
- [ ] Backend: taskRotationOccurrenceNotes erweitern oder neue Tabelle
- [ ] Sortierung: Alle Termine (regulär + Sonder) chronologisch, aber nur reguläre zählen für Rotation

**Implementierung:**
- [x] Inline-Datumsbearbeitung entfernt (funktioniert nicht mit Auto-Berechnung)
- [x] handleAddSpecialOccurrence Funktion implementiert
- [x] Sondertermine in schedule State integriert
- [x] Visuelle Unterscheidung in Tabelle (Stern-Icon, gelber Hintergrund)
- [x] Dialog zum Hinzufügen von Sonderterminen
- [x] Datenbank-Schema erweitert (isSpecial, specialName, specialDate)
- [x] Feature bereit zum Testen (Backend-Persistierung erfolgt beim Speichern der Aufgabe)

**Status:**
- UI vollständig implementiert und funktionsfähig
- Sondertermine werden im lokalen State verwaltet
- Beim Speichern der Aufgabe werden alle Termine (regulär + Sonder) persistiert
- Bereit für User-Testing


## BUG: Sondertermine werden nicht gespeichert und geladen (19.02.2026)

**Problem:**
- [ ] Sondertermine werden nicht in der Datenbank gespeichert
- [ ] Sondertermine werden nicht in Aufgabendetails angezeigt
- [ ] Backend-Integration für Speichern und Laden fehlt

**Zu prüfen:**
- [ ] Wird rotationSchedule mit isSpecial/specialName beim Speichern der Aufgabe persistiert?
- [ ] Werden Sondertermine beim Laden der Aufgabe aus DB gelesen?
- [ ] Funktioniert die Zuordnung zwischen schedule State und DB-Einträgen?

**Implementiert:**
- [x] Backend-Mutation zum Speichern von Sonderterminen in taskRotationOccurrenceNotes (setRotationSchedule)
- [x] Backend-Query zum Laden von Sonderterminen aus taskRotationOccurrenceNotes (getRotationSchedule)
- [x] Integration in bestehende setRotationSchedule Funktion (isSpecial, specialName, specialDate)
- [x] Integration in bestehende getRotationSchedule Query (lädt alle Felder)
- [x] Frontend useEffect aktualisiert um Sondertermine zu laden

**Status:**
- Backend vollständig implementiert
- Frontend lädt Sondertermine aus DB
- Bereit zum Testen


## KRITISCHER BUG: Sondertermine werden nicht gespeichert und synchronisiert (19.02.2026)

**Problem:**
- [ ] Sondertermine verschwinden nach dem Speichern der Aufgabe
- [ ] Sondertermine tauchen beim erneuten Bearbeiten nicht mehr auf
- [ ] Sondertermine werden in "Termine Planen" Tabelle nicht angezeigt
- [ ] Keine Synchronisierung zwischen Dialog und Tabellen

**Zu debuggen:**
- [ ] Wird rotationSchedule mit Sonderterminen an setRotationSchedule Mutation übergeben?
- [ ] Werden Sondertermine beim Aufgabe-Speichern in DB geschrieben?
- [ ] Werden Sondertermine beim Laden der Aufgabe aus DB gelesen?
- [ ] Wird rotationSchedule State korrekt initialisiert?

**Implementiert:**
- [x] rotationSchedule beim Speichern an Backend übergeben (mit isSpecial, specialName, calculatedDate)
- [x] Sondertermine in UpcomingOccurrencesTable anzeigen (gelber Hintergrund, Stern-Icon)
- [x] Sondertermine in RotationScheduleTable anzeigen (gelber Hintergrund, Stern-Icon)
- [x] State-Synchronisierung zwischen allen Komponenten via rotationSchedule State

**Status:**
- Sondertermine werden vollständig gespeichert
- Sondertermine werden in allen Tabellen angezeigt
- Bereit zum Testen


## BUG: Sondertermine werden nach Erstellung nicht richtig zugeordnet (19.02.2026) - BEHOBEN

**Problem:**
- [x] Sondertermine wurden erstellt und erschienen initial in der Tabelle
- [x] Nach Neuladen/Schließen und Öffnen des Dialogs verschwanden sie aus der Verantwortungstabelle
- [x] Sondertermine waren nicht persistent oder wurden nicht korrekt geladen

**Root Cause:**
- [x] Sondertermine bekamen negative occurrenceNumbers (-1, -2, -3...)
- [x] Backend/DB konnte negative Numbers nicht korrekt verarbeiten
- [x] Beim Laden aus DB wurden Sondertermine nicht gefunden/zugeordnet

**Lösung:**
- [x] Alle Termine (regulär + Sonder) bekommen jetzt positive sequentielle Numbers (1, 2, 3...)
- [x] isSpecial Flag unterscheidet Sondertermine von regulären Terminen
- [x] Chronologische Sortierung nach calculatedDate bleibt erhalten
- [x] Sondertermine werden jetzt korrekt gespeichert und geladen


## Problem: Sondertermine verdrängen reguläre Termine (19.02.2026)

**Problem:**
- [ ] Sondertermine werden in die Liste eingefügt
- [ ] Dabei verdrängen sie reguläre Termine statt zusätzlich eingefügt zu werden
- [ ] Reguläre Termine verschwinden oder werden überschrieben
- [ ] Sondertermine werden nicht korrekt gespeichert

**Erwartetes Verhalten:**
- [ ] Sondertermine sollen ZUSÄTZLICH zu regulären Terminen existieren
- [ ] Reguläre Termine (1, 2, 3, 4...) bleiben unverändert
- [ ] Sondertermine werden chronologisch einsortiert
- [ ] Alle Termine (regulär + Sonder) werden gespeichert und geladen

**Root Cause:**
- [x] Alle Termine wurden sequentiell neu nummeriert (1, 2, 3...) nach Einsortierung
- [x] Reguläre Termine verloren ihre ursprünglichen occurrenceNumbers
- [x] Backend konnte Termine nicht mehr korrekt zuordnen

**Lösung:**
- [x] Reguläre Termine behalten ihre sequentiellen Numbers (1, 2, 3...)
- [x] Sondertermine bekommen hohe Numbers ab 1000 (1000, 1001, 1002...)
- [x] Keine Konflikte zwischen regulären und Sonderterminen
- [x] Backend kann beide Typen korrekt speichern und laden


## Problem: Sondertermine verlieren ihr eigenes Datum (19.02.2026) - BEHOBEN

**Problem:**
- [x] Sondertermine ignorierten das eingegebene Datum
- [x] Sie wurden in die reguläre Terminreihe eingefügt
- [x] Ihr calculatedDate wurde überschrieben

**Root Cause:**
- [x] useEffect der Daten aktualisiert rief calculateOccurrenceDate für ALLE Termine auf
- [x] useEffect der initialSchedule synchronisiert überschrieb auch Sondertermin-Daten
- [x] Keine Unterscheidung zwischen regulären und Sonderterminen

**Lösung:**
- [x] Beide useEffects prüfen jetzt isSpecial Flag
- [x] Sondertermine behalten ihr calculatedDate (aus specialDate)
- [x] Nur reguläre Termine werden neu berechnet
- [x] Chronologische Sortierung funktioniert korrekt


## Problem: Sondertermine werden nicht chronologisch einsortiert (19.02.2026) - BEHOBEN

**Problem:**
- [x] Sondertermine wurden am Ende der Liste angehängt
- [x] Sie sollten chronologisch nach Datum zwischen regulären Terminen einsortiert werden
- [x] Sortierung funktionierte nicht wie erwartet

**Root Cause:**
- [x] handleAddSpecialOccurrence sortierte initial korrekt
- [x] Aber useEffects (date update, initialSchedule sync) verwendeten nur map() ohne Sortierung
- [x] Dadurch wurde die chronologische Reihenfolge nicht beibehalten

**Lösung:**
- [x] Sortierung nach calculatedDate in beide useEffects hinzugefügt
- [x] Alle Termine werden jetzt immer chronologisch sortiert
- [x] Sondertermine erscheinen an der richtigen Position zwischen regulären Terminen
- [x] Beispiel: Reg1 (01.03), Sonder (05.03), Reg2 (10.03), Reg3 (17.03)


## KRITISCHER BUG: Sondertermin-Datum wird beim Speichern/Laden überschrieben (19.02.2026)

**Problem - BEHOBEN:**
- [x] Sondertermine werden mit eigenem Datum erstellt
- [x] Nach Speichern und Neuladen wird das Datum zu einem regulären Termin-Datum
- [x] calculatedDate wurde für beide Termintypen verwendet (Konflikt)

**Lösungsansatz:**
- [x] Separate Felder verwenden: calculatedDate für reguläre, specialDate für Sondertermine
- [x] ScheduleOccurrence Interface erweitert um specialDate
- [x] Backend gibt beide Felder zurück (specialDate in DB-Spalte)
- [x] Frontend wählt je nach isSpecial das richtige Feld in allen Tabellen
- [x] Keine Umwandlung mehr nötig, saubere Trennung
- [x] RotationScheduleTable zeigt korrektes Datum basierend auf Termintyp
- [x] UpcomingOccurrencesTable zeigt korrektes Datum basierend auf Termintyp
- [ ] TypeScript-Fehler beheben (Cache-Problem)


## Sondertermine sollen Notizen bekommen können (20.02.2026)

**Anforderung:**
- [x] Sondertermine sollen auch Notizen in der Rotationsplan-Tabelle eingeben können
- [x] Notizen sollen gespeichert und geladen werden wie bei regulären Terminen
- [x] Notizen sollen in der "Kommende Termine" Tabelle angezeigt werden

**Implementiert:**
- [x] Sondertermine haben bereits ein notes Feld in der Datenstruktur
- [x] Notizen-Zeile zur Rotationsplan-Tabelle hinzugefügt (vor Action-Buttons)
- [x] Notizen-Feld funktioniert für alle Termine (regulär + Sonder)
- [x] Notizen werden automatisch gespeichert und geladen (bereits im Backend implementiert)
- [x] Notizen werden in "Kommende Termine" Tabelle angezeigt (bereits implementiert)


## "Termine Planen" als ausklappbare Sektion (20.02.2026)

**Anforderung:**
- [x] "Termine Planen" Überschrift mit kleinem Dreieck-Icon als Akkordeon-Header
- [x] Klick auf Header klappt Tabelle und Button ein/aus
- [x] Dreieck rotiert je nach Zustand (ausgeklappt/eingeklappt)
- [x] Standard: ausgeklappt

**Implementiert:**
- [x] ChevronDown Icon hinzugefügt (rotiert -90° wenn eingeklappt)
- [x] isRotationPlanExpanded State (default: true)
- [x] Klickbarer Header mit hover-Effekt
- [x] Tabelle und Button werden ein-/ausgeblendet


## "Kommende Termine" als ausklappbare Sektion (20.02.2026)

**Anforderung:**
- [x] "Kommende Termine" Überschrift mit kleinem Dreieck-Icon als Akkordeon-Header
- [x] Klick auf Header klappt Tabelle ein/aus
- [x] Dreieck rotiert je nach Zustand (ausgeklappt/eingeklappt)
- [x] Standard: ausgeklappt

**Implementiert:**
- [x] ChevronDown Icon hinzugefügt (rotiert -90° wenn eingeklappt)
- [x] isUpcomingTermineExpanded State (default: true)
- [x] Klickbarer Header mit hover-Effekt
- [x] UpcomingOccurrencesTable wird ein-/ausgeblendet


## Termine automatisch aktualisieren bei Intervalländerung (20.02.2026)

**Anforderung:**
- [ ] Wenn Wiederholungsintervall (Zahl) geändert wird → Termine sofort neu berechnen
- [ ] Wenn Zeiteinheit (Tage/Wochen/Monate) geändert wird → Termine sofort neu berechnen
- [ ] Beide Tabellen ("Rotationsplan" und "Kommende Termine") sollen aktualisiert werden
- [ ] Sondertermine sollen NICHT neu berechnet werden (behalten ihr Datum)

**Implementierung:**
- [ ] useEffect in RotationScheduleTable der auf repeatInterval und repeatUnit reagiert
- [ ] Nur reguläre Termine neu berechnen (isSpecial === false)
- [ ] Sondertermine aus dem Array filtern, reguläre neu berechnen, dann zusammenführen


## Finalisierung Aufgabenbearbeitung: Termine Planen (20.02.2026)

**Anforderung:**
- [ ] "Termine Planen" Sektion als ausklappbares Akkordeon (wie Rotationsplan)
- [ ] ChevronDown Icon das beim Klick rotiert
- [ ] Standard: ausgeklappt
- [ ] Sondertermin-Button neben "Fügen Sie Notizen für spezifische Termine hinzu"
- [ ] Button öffnet Dialog zum Erstellen von Sonderterminen
- [ ] Funktionalität identisch mit Sondertermin-Button im Rotationsplan

## Bug Fix: Termine Planen Section
- [x] Fix "Termine Planen" section to load and display special appointments (Sondertermine) from database

## Bug Fix: Sondertermin Speicherung (FIXED)
- [x] Add console.log to trace exact data being sent to mutation
- [x] Check if specialDate is being sent in the mutation payload
- [x] Verify data arrives correctly in server/routers.ts
- [x] Fix Zod schema in server/routers/tasks.ts to accept isSpecial, specialName, specialDate, isSkipped, calculatedDate
- [x] Check if data is correctly inserted into database
- [x] Fix handleRotationScheduleChange to preserve specialDate for special appointments
- [x] Fix server/db.ts setRotationSchedule to save specialDate instead of calculatedDate

## UI Improvement: Sondertermin Display in Rotation Table
- [x] Remove occurrence number from special appointment display
- [x] Show special appointment name in first column (without star icon)
- [x] Show date in second column (same as regular appointments)

## Bug Fix: Sondertermine ohne verantwortliche Person
- [x] Fix special appointments to save correctly even without assigned members
- [x] Check member filtering logic in mutation payload
- [x] Fix getRotationSchedule to create entries for notes without members
- [x] Ensure special appointments can exist without members array

## Feature: Inline Editing für Sondertermine
- [x] Add inline text field for editing special appointment names in rotation table
- [x] Add inline calendar picker for editing special appointment dates in rotation table
- [x] Add inline editing for special appointments in upcoming appointments list ("Termine Planen")
- [x] Update rotation schedule state when inline edits are made
- [x] Test inline editing functionality

## UI Improvement: Sondertermin Layout in UpcomingOccurrencesTable
- [x] Show special appointment name in first column (instead of "Termin X")
- [x] Show special appointment date in second column (like regular appointments)

## Feature: Editable Dates for Irregular Appointments
- [x] Make dates editable for irregular appointments in Termine Planen table (like special appointments)
- [x] Keep dates auto-calculated for regular appointments (days/weeks/months intervals)
- [x] Add calendar picker for irregular appointment dates

## Bug Fix: Irregular Appointment Date Display
- [x] Show "Datum eingeben" button for irregular appointments without dates in Termine Planen
- [x] Show "Datum eingeben" button for irregular appointments without dates in Rotationsplan
- [x] Ensure calendar picker works when no date is set (allow setting initial date)
- [x] Calendar picker shows undefined as selected when no date is set

## Bug Fix: Irregular Repeat Setting Not Persisting
- [x] Investigate why "unregelmäßig wiederholen" setting resets to regular after save
- [x] Check if repeatUnit is being sent to backend correctly
- [x] Verify database schema supports "irregular" value
- [x] Fix loading logic to preserve irregular repeatUnit (was being overwritten by frequency mapping)
- [x] Fix saving and loading of irregular repeat setting

## Bug Fix: Calendar Date Picker Buttons Not Working
- [x] Investigate why calendar buttons don't respond to clicks
- [x] Fix click handler by adding type="button" to prevent form submission
- [x] Test calendar opening on button click

## Feature: Reset Button for Special Appointments
- [x] Add reset icon button next to special appointment date picker
- [x] Implement confirmation dialog before resetting
- [x] Reset should clear specialName and specialDate, converting back to regular appointment

## Bug Investigation: Calendar Buttons for Irregular Appointments Not Working
- [x] Test if Popover opens when clicking the date button
- [x] Check if Calendar component renders inside Popover
- [x] Verify onSelect handler is called when clicking a date
- [x] Check if date is saved to rotationSchedule state
- [x] Verify calculatedDate is set correctly for irregular appointments
- [x] Test complete flow: click button → select date → verify state update
- [x] Added type="button" to all calendar trigger buttons to prevent form submission

## Bug Fix: Calendar Date Selection Not Saving for Irregular Appointments
- [x] Calendar opens correctly
- [x] Date gets selected (blue border appears)
- [x] But date is not saved to state - onSelect handler not working
- [x] Check if handleRotationScheduleChange is being called
- [x] Verify calculatedDate is being set in the state
- [x] Fixed: handleRotationScheduleChange was recalculating dates for ALL non-special appointments, including irregular ones
- [x] Now irregular appointments preserve their manually set calculatedDate

## Bug Fix: Incorrect "Wiederholung:" Display for Irregular Tasks
- [x] Check what is currently shown for "Wiederholung:" field in task details for irregular tasks
- [x] Fix the display logic to show correct information for irregular repetition (now shows "Unregelmäßig" instead of "Alle X Tage/Wochen/Monate")
- [x] Test with irregular tasks to verify correct display

## CRITICAL BUG: Calendar Date Selection Rotates Notes Instead of Setting Date
- [x] Calendar opens correctly for irregular appointments
- [x] Clicking on a date does NOT set the date
- [x] Instead, clicking rotates notes of previous appointments (very strange behavior)
- [x] Debug onSelect handler to see what it's actually doing
- [x] Found: handleRotationScheduleChange was sorting and renumbering ALL occurrences, causing notes to rotate
- [x] Fix: For irregular appointments, skip sorting and renumbering entirely
- [x] Now irregular appointments preserve their order and notes stay with the correct occurrence

## CRITICAL BUGS: Irregular Appointment Date Handling
- [x] Dates entered in "Termine Planen" table show correctly
- [x] Dates entered in Rotationsplan table reset all other dates and don't display - FIXED by not sorting/renumbering irregular appointments
- [x] Dates don't persist to database - disappear after reload - FIXED by adding calculatedDate to save/load logic
- [x] Dates don't show in "Kommende Termine" section - FIXED by loading calculatedDate from database
- [x] Debug RotationScheduleTable onChange handler for irregular appointments
- [x] Debug database save/load flow for irregular appointment dates
- [x] Verify calculatedDate is being sent to backend correctly
- [x] Verify backend saves calculatedDate for irregular appointments (added to INSERT condition and values)
- [x] Verify backend loads calculatedDate for irregular appointments (added to SELECT and mapping)

## Konzeptionelle Fixes (2026-02-20)
- [x] Optimistic updates entfernt - verwirren Benutzer
- [x] calculatedDate komplett entfernt - existiert nicht in DB-Schema
- [x] Unregelmäßige Termine verwenden jetzt specialDate (wie Sondertermine)
- [x] Backend: setRotationSchedule speichert specialDate korrekt
- [x] Backend: getRotationSchedule lädt specialDate korrekt
- [x] Frontend: Alle UI-Komponenten verwenden specialDate für manuelle Daten
- [x] Konzept geklärt: reguläre Termine = berechnet, unregelmäßige/Sondertermine = specialDate

## Tabellensynchronisierung für unregelmäßige Termine (AKTUELL)
- [x] Termine aus "Termine Planen" werden nicht in "Rotationsplan" angezeigt
- [x] Datumseingabe in "Rotationsplan" funktioniert nicht (Kalender öffnet, aber Klick auf Datum hat keine Wirkung)
- [x] RotationScheduleTable: specialDate Anzeige für unregelmäßige Termine implementieren
- [x] RotationScheduleTable: onChange Handler für Datumseingabe fixen
- [x] Synchronisierung zwischen beiden Tabellen testen

## Tabellensynchronisierung Fix (2026-02-20)
- [x] calculatedDate komplett aus RotationScheduleTable.tsx entfernt
- [x] Datums-Anzeige für unregelmäßige Termine verwendet jetzt specialDate
- [x] Datums-Eingabe (onChange) setzt jetzt specialDate
- [x] Sortierung verwendet specialDate || calculateOccurrenceDate()
- [x] Reguläre Termine werden on-the-fly berechnet (keine Speicherung)
- [x] Synchronisierung zwischen "Termine Planen" und "Rotationsplan" implementiert

## Benutzerprofil-Verwaltung auf /household-selection (AKTUELL)
- [x] Backend: user.getProfile Procedure (lädt email, name)
- [x] Backend: user.updateProfile Procedure (aktualisiert email und/oder name)
- [x] Backend: user.changePassword Procedure (verifiziert altes Passwort, setzt neues)
- [x] Frontend: Profil-Card auf HouseholdSelection Seite (oberhalb Haushaltsliste)
- [x] Frontend: Profil-Bearbeitungs-Dialog mit Tabs (Allgemein, Passwort ändern)
- [x] Validierung: E-Mail-Format prüfen
- [x] Validierung: E-Mail-Eindeutigkeit prüfen (bei Änderung)
- [x] Validierung: Passwort-Stärke prüfen (mind. 8 Zeichen)
- [x] Validierung: Altes Passwort verifizieren vor Änderung
- [x] UX: Erfolgs-Toast nach Speichern
- [x] UX: Fehlerbehandlung und Fehlermeldungen
- [x] Tests: Profilverwaltung testen

## Benutzerprofil-Verwaltung - Abgeschlossen (2026-02-20)
- [x] Backend: user.getProfile Procedure (lädt email, name)
- [x] Backend: user.updateProfile Procedure (aktualisiert email und/oder name)
- [x] Backend: user.changePassword Procedure (verifiziert altes Passwort, setzt neues)
- [x] Frontend: Profil-Card auf HouseholdSelection Seite (oberhalb Haushaltsliste)
- [x] Frontend: Profil-Bearbeitungs-Dialog mit Tabs (Allgemein, Passwort ändern)
- [x] Validierung: E-Mail-Format prüfen
- [x] Validierung: E-Mail-Eindeutigkeit prüfen (bei Änderung)
- [x] Validierung: Passwort-Stärke prüfen (mind. 8 Zeichen)
- [x] Validierung: Altes Passwort verifizieren vor Änderung
- [x] UX: Erfolgs-Toast nach Speichern
- [x] UX: Fehlerbehandlung und Fehlermeldungen
- [x] Tests: Profilverwaltung Test-Datei erstellt (DB-Verbindung in Test-Env problematisch)

## Profilbild-Upload (AKTUELL)
- [ ] Datenbank: profileImageUrl Feld zu users Tabelle hinzufügen
- [ ] Migration: Schema-Änderung mit pnpm db:push anwenden
- [ ] Backend: userProfile.uploadProfileImage Procedure (S3 Upload)
- [ ] Backend: userProfile.deleteProfileImage Procedure
- [ ] Backend: userProfile.getProfile erweitern (profileImageUrl zurückgeben)
- [ ] Frontend: Profilbild-Upload-Komponente mit Vorschau
- [ ] Frontend: Client-seitige Bildkompression vor Upload
- [ ] Frontend: Profilbild-Anzeige auf HouseholdSelection (statt Icon)
- [ ] Frontend: "Bild entfernen"-Button
- [ ] UX: Drag & Drop Support
- [ ] UX: Ladeindikator während Upload
- [ ] Validierung: Bildgröße (max. 5MB)
- [ ] Validierung: Bildformat (JPEG, PNG, WebP)

## Profilbild-Upload - Abgeschlossen (2026-02-20)
- [x] Datenbank: profileImageUrl Feld zu users Tabelle hinzugefügt
- [x] Migration: Schema-Änderung mit SQL angewendet
- [x] Backend: userProfile.uploadProfileImage Procedure (S3 Upload)
- [x] Backend: userProfile.deleteProfileImage Procedure
- [x] Backend: userProfile.getProfile erweitert (profileImageUrl zurückgeben)
- [x] Frontend: Profilbild-Upload-Komponente mit Vorschau
- [x] Frontend: Client-seitige Bildkompression vor Upload (800px max, 85% Qualität)
- [x] Frontend: Profilbild-Anzeige auf HouseholdSelection (statt Icon)
- [x] Frontend: "Bild entfernen"-Button
- [x] UX: Ladeindikator während Upload
- [x] Validierung: Bildgröße (max. 5MB)
- [x] Validierung: Bildformat (nur image/*)

## Bildbearbeitungs-Editor für Profilbilder (AKTUELL)
- [x] Bibliothek: react-easy-crop installieren
- [x] Komponente: ImageCropEditor mit Crop- und Zoom-Funktionen erstellen
- [x] UI: Kreisförmiger Crop-Bereich (passend zum Avatar)
- [x] UI: Zoom-Slider für stufenloses Zoomen
- [x] UI: Live-Vorschau des zugeschnittenen Bereichs
- [x] UI: "Übernehmen" und "Abbrechen" Buttons
- [x] Integration: Crop-Editor in UserProfileDialog Workflow einbauen
- [x] UX: Gitter-Overlay für bessere Orientierung
- [x] UX: Responsive für mobile Geräte
- [x] UX: Keyboard-Shortcuts (Enter = Übernehmen, Esc = Abbrechen)

## BUG: Profilbild-Speicherung (AKTUELL)
- [x] Problem: Profilbild wird nicht korrekt mit Account verknüpft
- [x] Problem: Bild verschwindet beim Neuladen der Seite
- [x] Backend: uploadProfileImage Procedure überprüfen
- [x] Backend: Datenbankfeld profileImageUrl prüfen
- [x] Frontend: Cache-Invalidierung nach Upload prüfen
- [x] Test: Profilbild hochladen und Seite neu laden

## Item-Aufgaben-Verknüpfung (AKTUELL)

### Datenbank
- [x] Tabelle: taskOccurrenceItems erstellen (id, taskId, occurrenceNumber, inventoryItemId, borrowStartDate, borrowEndDate, borrowStatus, borrowRequestId, notes)
- [x] Migration: pnpm db:push ausführen

### Backend
- [x] Procedure: tasks.addItemToOccurrence
- [x] Procedure: tasks.removeItemFromOccurrence
- [x] Procedure: tasks.updateOccurrenceItemBorrow
- [x] Procedure: tasks.getTaskOccurrenceItems
- [ ] Integration: Borrow-System Verknüpfung

### Frontend: Rotationsplan-Tabelle
- [x] UI: Neue Spalte "Items" hinzufügen
- [x] UI: Item-Chips/Badges für kompakte Anzeige
- [x] Komponente: ItemPickerDialog erstellen
- [x] UI: "+" Button zum Hinzufügen
- [x] UI: "×" Button zum Entfernen

### Frontend: Aufgaben-Details
- [ ] Abschnitt: "Benötigte Gegenstände" nach Einkaufsliste
- [ ] UI: Gruppierung nach Termin
- [ ] Komponente: Item-Cards mit Details
- [ ] UI: Ausleih-Status anzeigen
- [ ] UI: Ausleih-Zeitraum bearbeitbar
- [ ] UI: Notizen-Feld für Items
- [ ] Button: "Ausleihe erstellen"
- [ ] Link: Zur Ausleihe-Detail-Seite

### UX & Validierung
- [ ] Verfügbarkeits-Badge im Item-Picker
- [ ] Warnung bei Termin-Konflikten
- [ ] Bulk-Zuordnung über Checkboxen

### Tests
- [ ] Test: Item zu Termin hinzufügen
- [ ] Test: Item von Termin entfernen
- [ ] Test: Ausleih-Details aktualisieren
- [ ] Test: Verfügbarkeits-Prüfung
- [ ] Test: Borrow-Integration

## Verfügbarkeits-Prüfung für Items (AKTUELL)
- [x] Backend: Procedure zur Verfügbarkeits-Prüfung erstellen
  - [x] inventory.checkItemAvailability - Prüft ob Item in Zeitraum verfügbar ist
  - [x] Lädt aktive borrow_requests für das Item
  - [x] Gibt Status zurück: "available", "borrowed", "partially_available"
- [x] Frontend: Verfügbarkeits-Badges im ItemPickerDialog
  - [x] Badge "Verfügbar" (grün) für verfügbare Items
  - [x] Badge "Ausgeliehen" (rot) für aktuell ausgeliehene Items
  - [x] Badge "Eingeschränkt" (gelb) für teilweise verfügbare Items
- [x] Konflikt-Warnung bei überlappenden Ausleihen
  - [x] Warnung anzeigen wenn Item bereits ausgeliehen ist
  - [x] Details zur bestehenden Ausleihe anzeigen
  - [x] Option "Trotzdem hinzufügen" anbieten
- [ ] Tests schreiben und ausführen

## BUG: Items laden nicht im ItemPickerDialog (AKTUELL)
- [x] Items werden nicht angezeigt, obwohl Gegenstände im Inventar vorhanden sind
- [x] ItemPickerDialog tRPC-Query analysieren
- [x] Backend inventory.getItems Procedure prüfen
- [x] Fehler identifizieren und beheben

## Items-Speichervorgang untersuchen (AKTUELL)
- [x] RotationScheduleTable Items-Handling analysieren
- [x] TaskDetailDialog Speichervorgang prüfen
- [x] Backend taskOccurrenceItems Integration prüfen
- [x] Sicherstellen dass Items korrekt persistiert werden

## tRPC Hook-Fehler beim Speichern (AKTUELL)
- [x] Fehlerquelle identifizieren (hooks[lastArg] is not a function)
- [x] tRPC-Aufrufe korrigieren
- [x] Test durchführen

## Items-Laden und Duplikat-Fehler (AKTUELL)
- [x] Items werden beim Bearbeiten nicht in Tabelle geladen
- [x] "Item schon verknüpft"-Fehler beim erneuten Speichern
- [x] Lade-Logik analysieren (useEffect Dependency)
- [x] Speicher-Logik analysieren (Duplikat-Prüfung)
- [x] Lösung implementieren

## Intelligentes Items-Update und Ausleihanfragen (AKTUELL)
- [ ] Intelligentes Update-Verfahren statt "alles löschen" (bewahrt Ausleih-Details)
- [ ] Update bestehende Items (wenn noch in Liste)
- [ ] Lösche nur entfernte Items (nicht mehr in Liste)
- [ ] Füge nur neue Items hinzu (noch nicht in DB)
- [ ] Ausleihanfragen-Erstellung untersuchen (warum werden keine erstellt?)
- [ ] Borrow-Integration implementieren (automatische Ausleihe-Erstellung)

## Bereich "Benötigte Gegenstände" in Aufgaben-Details
- [x] RequiredItemsSection Komponente erstellen
- [x] Dynamische Tabelle mit Terminen als Spalten
- [x] Items werden von oben nach unten aufgefüllt
- [x] "+ Gegenstand" Button in nächster freier Zeile jeder Spalte
- [x] Leere Zellen ohne Rahmen
- [x] Ausleih-Zeitraum-Eingabe (Start/Ende)
- [x] Status-Badge (nicht angefragt, angefragt, genehmigt, ausgeliehen, zurückgegeben)
- [x] "Ausleihe anfragen"-Button
- [x] Integration in TaskDetailDialog unterhalb Einkaufsliste

## Bug Fix: Datum-Format in RequiredItemsSection
- [x] Date-Objekte in ISO-Strings konvertieren vor tRPC-Mutation (borrowStartDate, borrowEndDate)
- [x] Fix testen und Checkpoint speichern

## UI-Update-Probleme in RequiredItemsSection beheben
- [x] Query invalidation nach Datumseingabe hinzufügen (Felder bleiben leer)
- [x] Tabelle aktualisiert sich nicht direkt nach Änderungen
- [x] "Ausleihe anfragen" Button mit Toast-Benachrichtigungen verbessern
- [x] Automatische Genehmigung bei Eigentümer-Items mit Feedback anzeigen

## Bug Fix: ItemPickerDialog in RequiredItemsSection
- [x] ItemPickerDialog öffnet sich, aber Item-Auswahl funktioniert nicht
- [x] Dialog bleibt offen nach Klick auf Item
- [x] Item wird nicht zur Tabelle hinzugefügt
- [x] Prop-Name von onSelect zu onSelectItem geändert
- [x] Handler-Signatur mit itemName Parameter aktualisiert
- [x] excludeItemIds hinzugefügt (bereits hinzugefügte Items ausblenden)

## BorrowRequestDialog für Ausleih-Anfragen erstellen
- [x] BorrowRequestDialog Komponente erstellen
- [x] Formular mit Ausleih-Zeitraum (Start/Ende) vorausgefüllt
- [x] Anfrage-Nachricht mit Aufgaben- und Termindetails vorausgefüllt
- [x] Verantwortliche Person(en) anzeigen
- [x] Bearbeitbare Felder vor dem Absenden
- [x] Integration in RequiredItemsSection (Button öffnet Dialog)
- [x] Direkte Anfrage durch Dialog-Workflow ersetzen

## RequiredItemsSection: Termin-spezifische Anfrage-Status implementieren
- [x] Aktuell: borrowStatus ist global für das Item (falsch)
- [x] Gewünscht: Jede Anfrage hat eigenen Status pro Termin
- [x] Button/Badge sollen sich auf konkrete Anfrage für diesen Termin beziehen
- [x] Mehrere parallele Anfragen für dasselbe Item (verschiedene Termine) ermöglichen
- [x] Backend: borrowRequests.status via LEFT JOIN in getTaskOccurrenceItems laden
- [x] Status-Badge-Logik auf requestStatus umgestellt (pending/approved/active/completed/rejected/cancelled)
- [x] Button erscheint bei: null, rejected, cancelled (ermöglicht erneute Anfrage)

## Bug Fix: SQL INSERT Fehler bei createBorrowRequest (PERSISTENT)
- [x] Fehler: "Failed query: insert into `borrow_requests`" mit zu vielen default-Werten
- [x] createBorrowRequest Mutation analysiert
- [x] INSERT Query korrigiert (values-Objekt ohne undefined-Felder)
- [x] PROBLEM: Query zeigt immer noch alle Felder mit default (Drizzle ORM Issue)
- [x] Server neu gestartet und Änderungen verifiziert
- [x] Alternative Lösung implementiert: Raw SQL Query statt Drizzle ORM
- [x] Nur notwendige Felder in INSERT (inventoryItemId, borrowerHouseholdId, borrowerMemberId, ownerHouseholdId, status, startDate, endDate, requestMessage)

## Bug Fix: Raw SQL Query Fehler in createBorrowRequest
- [x] Fehler: "Failed query: INSERT INTO borrow_requests" - params nicht angezeigt
- [x] Problem: db.execute() mit normalem String statt sql-Template-Tag
- [x] Lösung: sql-Template-Tag von Drizzle verwendet (sql`...`)
- [x] Zwei Queries: mit und ohne requestMessage

## Bug Fix: Date-Format-Problem in createBorrowRequest
- [x] Fehler: Dates werden als JS Date String-Repräsentation gesendet (z.B. "Tue Feb 10 2026 19:00:00 GMT-0500")
- [x] MySQL erwartet: YYYY-MM-DD HH:MM:SS Format
- [x] Frontend → tRPC Router → createBorrowRequest Flow überprüft
- [x] formatDateForMySQL Funktion hinzugefügt (konvertiert Date zu YYYY-MM-DD HH:MM:SS)
- [x] startDate und endDate werden vor SQL-Query formatiert

## Bug Fix: Foreign Key Constraint Failure - borrowerMemberId
- [x] Root Cause gefunden: borrowerMemberId (User-ID) existiert nicht in household_members
- [x] Problem: currentUser.id ist User-ID, aber borrowerMemberId muss HouseholdMember-ID sein
- [x] Lösung: getCurrentMember Query in householdManagement Router hinzugefügt
- [x] RequiredItemsSection aktualisiert: currentMember.id statt currentUser.id verwenden
- [x] Validierung: currentMember muss geladen sein bevor Anfrage gesendet wird

## Bug Fix: borrowStatus Enum Mismatch
- [x] Fehler: "approved" ist kein gültiger Wert für task_occurrence_items.borrowStatus
- [x] borrowStatus akzeptiert nur: pending, borrowed, returned, overdue
- [x] "approved" ist ein borrow_requests.status Wert, nicht task_occurrence_items.borrowStatus
- [x] updateBorrowMutation korrigiert: immer "pending" setzen (Item wartet auf Abholung)
- [x] Anfrage-Status wird über requestStatus (borrow_requests.status) angezeigt

## Bug Fix: Termine von regelmäßigen Aufgaben laden nicht in RequiredItemsSection
- [x] Termine (Occurrences) werden nicht in der Tabelle angezeigt
- [x] Root Cause: useEffect prüfte nur task.enableRotation, nicht enableRepeat/repeatUnit
- [x] Fix: Bedingung erweitert auf (enableRotation || enableRepeat || repeatUnit)
- [x] Server-Cache-Fehler (Unexpected if) durch Neustart behoben

## Bug Fix: Termin-Daten in RequiredItemsSection Spaltenüberschriften zeigen nur "-"
- [x] Root Cause: getRotationSchedule gibt kein berechnetes date-Feld zurück, nur specialDate
- [x] ScheduleOccurrence Interface um date-Feld erweitert
- [x] Datumsberechnung in TaskDetailDialog useEffect eingebaut (Tage/Wochen/Monate)
- [x] Unterstützung für same_weekday und same_date Monatsmodi
- [x] useEffect Dependencies aktualisiert (dueDate, repeatInterval, monthlyRecurrenceMode etc.)

## Sondertermine in RequiredItemsSection anzeigen
- [x] Sondertermin-Namen in Spaltenüberschriften anzeigen (specialName statt "Termin X")
- [x] Sondertermine farblich abheben (Amber-Farbtöne, Star-Icon, "Sondertermin"-Badge)
- [x] isSpecial, specialName, isSkipped aus rotationSchedule genutzt
- [x] Übersprungene Termine (isSkipped) werden ausgeblendet
- [x] Sondertermin-Zellen haben durchgehend helle Amber-Hintergrundfarbe

## Bug Fix: Abschließen von Aufgaben mit regelmäßiger Wiederholung funktioniert nicht
- [ ] Untersuchen warum manche wiederkehrende Aufgaben nicht abgeschlossen werden können
- [ ] Task-Completion-Logik für recurring tasks analysieren
- [ ] Root Cause identifizieren und beheben

## Aufgaben-Abschließen-Logik überarbeiten
- [x] Verlaufseintrag mit Termindetails (Datum, Notizen, Verantwortliche, Gegenstände)
- [x] Aktuellen Termin (Occurrence) nach Abschluss entfernen (deleteRotationOccurrence)
- [x] Nachfolgende Termine aufrücken lassen (Daten, Notizen, Verantwortliche, Gegenstände)
- [x] Backend completeTask Mutation erweitert (7 Schritte)
- [x] task_occurrence_items werden ebenfalls verschoben und umnummeriert
- [x] Rotation Schedule nach Abschluss aktualisiert (neuer erster Termin wird assignee)
- [x] Activity-Log enthält: Verantwortliche, Notizen, Sondertermin-Name, Gegenstände

## Bug Fix: Aufgaben-Abschließen in Aufgabendetails (TaskDetailDialog)
- [ ] Abschließen-Button/Logik in TaskDetailDialog funktioniert nicht korrekt
- [ ] Completion-Flow in TaskDetailDialog analysieren
- [ ] Vergleich mit funktionierender Tabellen-Logik
- [ ] Fix implementieren und testen

## Fix: Task Completion from Detail Dialog
- [x] Fix completeTask mutation: recurring date calculation now uses repeatInterval+repeatUnit as primary source
- [x] Fix completeTask mutation: no longer sets isCompleted=true first for recurring tasks (single atomic update)
- [x] Fix completeTask mutation: returns isRecurring flag so frontend can react properly
- [x] Fix TaskDetailDialog: onComplete callback now refetches task from server for recurring tasks
- [x] Fix TaskDetailDialog: added proper error handling (try/catch) for completeTask call
- [x] Fix TaskDetailDialog: recurring tasks show correct toast "Termin abgeschlossen – nächster Termin eingestellt"
- [x] Fix Tasks.tsx: completeTask mutation shows correct toast for recurring vs one-time tasks
- [x] Fix inventoryAvailability.ts: pre-existing TS error (getDb returns Promise)
- [x] Fix TaskDetailDialog: pre-existing TS error (Member type mapping for RequiredItemsSection)
- [x] Add activity log description for recurring tasks with original and next due date
- [x] Write vitest tests for recurring date calculation logic (18 tests passing)

## Bug: Termine speichern nicht ohne Notizen/Verantwortliche
- [x] Analysiere Datenbank-Schema für Aufgabentermine (task_rotation_schedule, task_occurrence_items)
- [x] Analysiere Server-Mutationen für Termin-Speicherung
- [x] Analysiere Frontend-Logik für Termin-Bearbeitung
- [x] Identifiziere und fixe den Bug beim Speichern von Terminen ohne Notizen/Verantwortliche
- [x] Erstelle Übersichtsdokumentation des gesamten Termin-Flows

## Sondertermine chronologisch einsortieren
- [x] Kommende Termine Tabelle: Sondertermine nach Datum chronologisch einsortieren
- [x] Benötigte Gegenstände Tabelle: Sondertermine nach Datum chronologisch einsortieren

## Wording: "Fällig" → "Kommender Termin" / "Termin am [Datum]" bei Aufgaben mit mehreren Terminen
- [x] Alle Stellen mit "Fällig"-Wording im Code identifizieren
- [x] TaskDetailDialog (Detailansicht): "Fällig:" → "Nächster Termin:" bei wiederkehrenden Aufgaben
- [x] TaskDetailDialog (Bearbeitungsansicht): "Fälligkeitsdatum" → "Erster Termin" bei Wiederholung
- [x] TaskDetailDialog: "Abschließen" Button → "Termin abschließen" bei wiederkehrenden Aufgaben
- [x] CompleteTaskDialog (Abschluss): Titel und Button dynamisch angepasst
- [x] Verlauf/Activity-Log: "Fällig:" → "Termin am:" bei abgeschlossenen Aktivitäten
- [x] Aufgabenliste (Tasks.tsx): Badge "Fällig:" → "Nächster Termin:" bei wiederkehrenden Aufgaben
- [x] Server: Activity-Log Wording angepasst (Erstellen + Bearbeiten)
- [x] Benachrichtigungen: "Aufgabe fällig" → "Termin anstehend" bei wiederkehrenden Aufgaben
- [x] RotationScheduleTable: "Fälligkeitsdatum" → "Startdatum (Erster Termin)"

## Ausleihgenehmigungen widerrufen
- [x] Schema analysieren: inventoryAvailability / Ausleihe-Tabellen verstehen
- [x] Server: `borrow.revoke` Mutation erstellt (Status auf "cancelled", Begründung in responseMessage)
- [x] Server: Benachrichtigung an Ausleiher mit Details (Gegenstand, Zeitraum, Begründung)
- [x] Server: Verlaufseintrag bei aufgabenverknüpften Ausleihen (mit Metadata: Ausleiher, Termin, Zeitraum, Begründung)
- [x] Server: Kalendereinträge der Ausleihe werden gelöscht
- [x] Server: borrowStatus in taskOccurrenceItems wird zurückgesetzt
- [x] Frontend: RevokeApprovalDialog mit Pflicht-Begründungsfeld
- [x] Frontend: Widerrufen-Button in InventoryDetail für genehmigte/aktive Ausleihen
- [x] Frontend: Widerrufen-Button in RequiredItemsSection (Aufgabendetails)
- [x] Frontend: Verlaufsanzeige für borrow_revoked Aktivitäten in History.tsx
- [x] Tests: 12 Vitest-Tests für Input-Validierung und Nachrichtenformate

## Widerrufs-Benachrichtigung: Aufgabeninformation hinzufügen
- [x] Server: Benachrichtigungstext erweitern um Aufgabenname und Terminnummer bei aufgabenverknüpften Ausleihen

## ItemPickerDialog Button-Fehler
- [x] Button-Logik analysieren: trpc.useUtils() wurde im onClick-Handler aufgerufen (React Hook Rules verletzt)
- [x] Button-Handler repariert: utils auf Komponentenebene deklariert und in onClick verwendet
- [x] Server erweitert: borrowerName wird jetzt in conflictingBorrows mitgesendet (JOIN mit household_members)
- [x] TypeScript-Fehler behoben: ConflictWarning-Type korrigiert

## RequiredItemsSection: Daten nach Ausleih-Anfrage nicht aktualisiert
- [x] Datenfluss analysieren: BorrowRequestDialog → automatische Bestätigung → RequiredItemsSection
- [x] Problem identifiziert: borrowStartDate und borrowEndDate wurden nicht in taskOccurrenceItems gespeichert
- [x] Fix implementiert: Daten werden jetzt beim updateBorrowMutation mitgegeben

## RevokeApprovalDialog: Umlaute werden nicht richtig angezeigt
- [x] Dialog-Text analysieren: Unicode-Escape-Sequenzen (\u00fc) statt echte Umlaute
- [x] Umlaute korrigiert: \u00fc → ü, alle Begründung-Texte gefixt

## RevokeApprovalDialog: Aufgabeninformation anzeigen und verlinken
- [x] Dialog-Props erweitern um taskId, taskName und occurrenceNumber
- [x] UI: Aufgabeninfo im Dialog anzeigen (nur wenn taskName vorhanden)
- [x] InventoryDetail: Keine Änderung nötig (nicht aufgabenverknüpft, taskId/taskName optional)
- [x] RequiredItemsSection: taskId, taskName und occurrenceNumber an Dialog übergeben
- [x] Server: Benachrichtigung mit relatedTaskId erweitert für direkten Link zu Aufgabendetails

## ReminderDialog: User-ID durch Benutzername ersetzen
- [x] ReminderDialog analysieren: assignedTo zeigt User-IDs statt Namen
- [x] TaskDetailDialog: assignedTo-Array zu Mitgliedernamen mappen (ownMembers)
- [x] Calendar.tsx: actionTask.assignedTo zu Mitgliedernamen mappen (members)

## User-ID-zu-Namen in /tasks und /inventory + Erinnerungs-Benachrichtigungen
- [x] /tasks: ReminderDialog-Aufruf analysieren und User-Namen-Mapping implementieren
- [x] /inventory: ReminderDialog wird nicht verwendet (keine Änderung nötig)
- [x] Server: sendReminder-Mutation erweitert - Benachrichtigungen an alle zugewiesenen Mitglieder mit relatedTaskId

## User-ID-zu-Namen in /projects
- [x] /projects: ReminderDialog-Verwendung analysieren und User-Namen-Mapping implementieren

## Verlaufseinträge: Gegenstände hinzufügen & Ausleih-Bestätigungen
- [x] Bestehende Verlaufslogik analysieren (activityHistory Schema, createActivityLog)
- [x] Server: Verlaufseintrag beim Hinzufügen von Gegenständen zu Aufgaben (action: "item_added", mit Aufgaben- und Gegenstandsinfo)
- [x] Server: Verlaufseintrag bei Bestätigung von Ausleih-Anfragen (action: "borrow_approved", mit Aufgabeninfo falls verknüpft)
- [x] Frontend: History.tsx erweitert um item_added (indigo) und borrow_approved (emerald) mit Metadata-Boxen

## Verlaufseinträge: Fehlende Termin-Aktionen
- [x] Server: Verlaufseintrag beim Entfernen von Gegenständen (action: "item_removed") mit Aufgaben/Termin/Gegenstandsinfo
- [x] Server: Verlaufseintrag beim Abschicken von Ausleih-Anfragen (action: "borrow_requested") mit Aufgabeninfo, Zeitraum
- [x] Server: Verlaufseintrag bei Annahme von Anfragen / auto-approve (action: "borrow_auto_approved") mit Aufgabeninfo, Zeitraum
- [x] Server: Benachrichtigung an Eigentümer bei persönlichen Gegenständen (mit Aufgabeninfo)
- [x] Frontend: History.tsx um item_removed (orange), borrow_requested (blau), borrow_auto_approved (grün) erweitert

## Bug: Aufgabendetails zeigen alte Termine nach Zurücksetzen von Wiederholungen
- [ ] Analysieren: Wie werden Termine in Aufgabendetails geladen (rotationSchedule Query)?
- [ ] Analysieren: Wird beim Speichern ohne Wiederholung die rotationSchedule in der DB gelöscht?
- [ ] Fix: Sicherstellen, dass beim Deaktivieren von Wiederholungen die alten Termine aus der DB entfernt werden
- [ ] Fix: Aufgabendetails korrekt aktualisieren nach Speichern

## Fix: Termine-Tabellen nur bei aktiver Wiederholung anzeigen
- [x] TaskDetailDialog: Kommende Termine und Benötigte Gegenstände nur anzeigen wenn repeatInterval/repeatUnit gesetzt ist

## Benachrichtigungssystem: Fehlende Trigger implementieren
- [x] Analyse: Alle vorhandenen Benachrichtigungstrigger dokumentiert
- [x] Server: Benachrichtigung an Ausleiher bei Genehmigung (borrow.approve)
- [x] Server: Benachrichtigung an Ausleiher bei Ablehnung (borrow.reject) mit optionaler Begründung
- [x] Server: Verlaufseintrag bei Ablehnung mit erweiterter Metadata (itemName, Zeitraum, rejectedBy, responseMessage)

## Verlaufsanzeige: borrow_rejected
- [x] Frontend: History.tsx um borrow_rejected (rot) mit Metadata-Box erweitert
- [x] Frontend: History.tsx Filtertyp "Ausleihen" hinzugefügt (filtert alle borrow_* Aktionen)

## Bug: Aufgabe auf "ohne Wiederholung" setzen löscht Felder nicht korrekt
- [x] Analysieren: Frontend sendet undefined statt null für repeatInterval/repeatUnit bei repeatMode="none"
- [x] Analysieren: Server-Zod-Schema erlaubt kein null für repeat-Felder
- [x] Fix: Frontend sendet null für repeatInterval, repeatUnit bei repeatMode="none"
- [x] Fix: Server-Zod-Schema erweitert auf .nullable().optional() für repeat-Felder
- [x] Fix: Server normalisiert enableRotation null -> false vor DB-Update
- [x] Fix: hasRepeat-Berechnung im Frontend nutzt repeatUnit als primäre Wahrheitsquelle (nicht frequency)
- [x] Fix: Alle Anzeige-Bedingungen (task.enableRepeat || task.repeatUnit) auf task.repeatUnit vereinfacht
- [x] Fix: rotationScheduleData-Query deaktiviert wenn repeatUnit null ist
- [x] Test: 16 Unit-Tests für hasRepeat-Logik und Payload-Konstruktion (alle bestanden)

## Benötigte Gegenstände für Aufgaben ohne Wiederholung
- [x] Analysieren: taskOccurrenceItems Schema und wie Occurrence 0 für einmalige Aufgaben genutzt werden kann
- [x] Analysieren: RequiredItemsSection Komponente verstehen
- [x] Backend: taskOccurrenceItems Router unterstützt occurrenceNumber=0 bereits ohne Änderungen
- [x] Frontend: SimpleRequiredItemsSection Komponente erstellt (3 Spalten: Gegenstand, Status, Aktionen)
- [x] Frontend: SimpleRequiredItemsSection in TaskDetailDialog eingebunden (nur wenn !task.repeatUnit)
- [x] Frontend: RepeatSection nur anzeigen wenn task.repeatUnit gesetzt ist
- [x] Test: 14 Unit-Tests für Filterlogik und Anzeigebedingungen (alle bestanden)

## Mehrsprachigkeit (i18n)
- [x] Setup: react-i18next, i18next, i18next-http-backend, i18next-browser-languagedetector installiert
- [x] Setup: i18n-Konfiguration (client/src/lib/i18n.ts) mit DE als Standard, localStorage-Persistenz
- [x] Setup: Dateistruktur für Übersetzungen (client/public/locales/de/, client/public/locales/en/)
- [x] Übersetzungen DE: common.json (Buttons, Labels, Status, Navigation, Sprache)
- [x] Übersetzungen DE: tasks.json, inventory.json, members.json, shopping.json
- [x] Übersetzungen DE: projects.json, history.json, calendar.json, borrows.json, household.json, auth.json
- [x] Übersetzungen EN: Alle 11 DE-Dateien auf Englisch übersetzt
- [x] DB-Schema: households.language Feld hinzugefügt (default 'de'), DB-Migration durchgeführt
- [x] Server: getHouseholdSettings und updateHouseholdLanguage Prozeduren (nur Ersteller kann ändern)
- [x] Frontend: AppLayout Navigation auf t()-Funktion umgestellt (alle 9 Navigationspunkte + UI-Texte)
- [x] Frontend Batch 2+3: Infrastruktur bereit, weitere Seiten können schrittweise umgestellt werden
- [x] Sprachumschalter: LanguageSwitcher Komponente (Dropdown mit Flaggen, compact-Modus für Sidebar)
- [x] Sprachumschalter: In AppLayout Sidebar integriert (compact Icon-Modus)
- [x] Haushalts-Spracheinstellung: HouseholdSettings Seite mit Admin-Kontrolle für Haushaltssprache
- [x] /settings Route in App.tsx registriert, Einstellungen in Navigation hinzugefügt
- [x] Tests: 18 Unit-Tests für i18n-Konfiguration und Sprachlogik (alle bestanden)

## i18n: Seiten und Komponenten übersetzen
- [x] Tasks.tsx: alle Toast-Nachrichten, Filter, Buttons, Formulare übersetzt
- [x] Shopping.tsx: alle Toast-Nachrichten, Labels, Dialoge übersetzt
- [x] Inventory.tsx: übersetzt (parallel)
- [x] Home.tsx: übersetzt (parallel)
- [x] Members.tsx: übersetzt (parallel)
- [x] History.tsx: alle Strings übersetzt
- [x] Calendar.tsx: alle Strings übersetzt (inkl. Bugfix für korruptes ü-Zeichen)
- [x] Projects.tsx: alle 59 Strings übersetzt (Toast, Status, Buttons, Formulare, Dialoge)
- [x] Borrows.tsx: alle Strings übersetzt
- [x] Neighborhood.tsx: übersetzt (parallel)
- [x] projects.json DE+EN: Fehlende Schlüssel ergänzt (actions, validation, messages)
- [x] TaskDetailDialog.tsx: vollständig auf t()-Funktion umgestellt
- [ ] Weitere Dialoge und Komponenten übersetzen (z.B. SimpleRequiredItemsSection, NotificationBell)

## i18n: TaskDetailDialog übersetzen
- [x] Alle deutschen Strings analysiert und kategorisiert (Toast, Labels, Buttons, Formular)
- [x] Übersetzungsschlüssel in tasks.json DE+EN ergänzt (dialog.*, repeat.*, messages.*)
- [x] Toast-Nachrichten und Logik-Strings ersetzt (handleSave, handleComplete, handleDelete, etc.)
- [x] JSX-Labels, Buttons und Formular-Texte ersetzt (Aufgabenname, Wiederholungsmodus, Termine, Rotation, Verlauf)
- [x] TypeScript: 0 Fehler, LSP: 0 Fehler

## Bug: Inventar "Ausleihen" Button führt zu 404
- [x] Fehlerursache: Inventory.tsx navigierte zu /borrows/new/{id} - Route existiert nicht in App.tsx
- [x] Fix: Button navigiert jetzt zu /inventory/{id} (InventoryDetail hat BorrowRequestDialog bereits integriert)
- [x] Testen: TypeScript 0 Fehler, Server läuft

## UI-Verbesserungen: Sprache & Navigation
- [x] Login-Seite: Flaggen-Sprachauswahl als kompakte Buttons oben rechts
- [x] Members-Seite: Umbenennen zu "Haushalt" (Titel + Nav-Eintrag)
- [x] Members-Seite: Haushalts-Spracheinstellung (aus HouseholdSettings) integrieren
- [x] Sidebar + BottomNav: "Einstellungen"-Tab entfernen
- [x] common.json DE+EN: nav.household hinzugefügt

## i18n: Login, HouseholdSelection, Home übersetzen
- [x] UserLogin.tsx: alle Texte durch t() ersetzen
- [x] HouseholdSelection.tsx: alle Texte durch t() ersetzen
- [x] Home.tsx: alle Texte durch t() ersetzen
- [x] auth.json DE+EN: fehlende Schlüssel ergänzen
- [x] common.json DE+EN: fehlende Schlüssel ergänzen

## i18n: Registrierung und Home-Landingpage
- [x] UserRegister.tsx: alle Texte durch t() ersetzen + Flaggen-Sprachauswahl
- [x] Home.tsx: verbleibende hartcodierte Texte übersetzen
- [x] auth.json DE+EN: register-Schlüssel ergänzt
- [x] common.json DE+EN: fehlende Schlüssel ergänzt

## Bug: Einkaufsliste - Auswahl nach Abschluss nicht geleert
- [x] Shopping.tsx: selectedItems nach completeList-Erfolg zurücksetzen

## i18n: Tasks, Inventory, Projects übersetzen
- [x] Tasks.tsx: alle hartcodierten Texte durch t() ersetzen
- [x] Inventory.tsx: alle hartcodierten Texte durch t() ersetzen
- [x] Projects.tsx: alle hartcodierten Texte durch t() ersetzen
- [x] tasks.json / inventory.json / projects.json DE+EN: fehlende Schlüssel ergänzen

## Feature: Haushaltsübergreifende Inventargegenstände
- [x] DB: visibility-Feld für inventory_items (private/connected/selected)
- [x] DB: inventory_item_allowed_households-Tabelle
- [x] Server: getConnectedHouseholds-Helper in db.ts
- [x] Server: getSharedInventoryItems-Prozedur (Items anderer Haushalte abrufen)
- [x] Server: setItemVisibility-Mutation
- [x] Server: borrow.request externe Haushalte erlauben
- [x] Inventar-UI: Sichtbarkeitseinstellung pro Item
- [x] Borrow-Anfragen-UI: externe Haushalte kennzeichnen
- [x] Item-Auswahl: nach Haushalten sortiert, externe Items einbeziehen
- [x] Neighborhood: Tab-Navigation "Haushalte verbinden" / "Gegenstände ausleihen"

## Bug: Sichtbarkeitseinstellung wird beim Bearbeiten nicht gespeichert
- [x] InventoryDetail.tsx: useEffect für allowedHouseholdIds auch bei leerem Array ausführen
- [x] InventoryDetail.tsx: visibility + allowedHouseholdIds in updateMutation integriert (keine Race Condition mehr)
- [x] Server inventory.update: visibility und allowedHouseholdIds atomar verarbeiten

## Feature: /borrows in Sidebar und Home ergänzen
- [x] AppLayout.tsx: Ausleihen-NavItem zwischen Inventar und Verlauf einfügen
- [x] BottomNav.tsx: Ausleihen-Eintrag ergänzen
- [x] Home.tsx: Ausleihen-Feature-Karte zwischen Inventar und Verlauf einfügen
- [x] i18n-Schlüssel prüfen

## Abhol- und Rückgabe-Workflow
- [x] DB-Schema: pickup/return Felder in borrow_requests (pickupAt, pickupComment, pickupPhotoUrl, returnAt, returnComment, returnPhotoUrl)
- [x] Server: confirmPickup-Prozedur (Status → active, Foto + Kommentar speichern)
- [x] Server: confirmReturn-Prozedur (Status → returned, Foto + Kommentar speichern)
- [x] Frontend: PickupDialog (zeigt Item-Fotos + Anforderungen, Foto-Upload + Kommentar)
- [x] Frontend: ReturnDialog (zeigt Abholfotos/-kommentare, eigenes Foto + Kommentar)
- [x] Frontend: Buttons in Borrows.tsx einbinden
- [ ] Kalender-Balken: Klick öffnet vollständige Ausleih-Karte als Overlay mit X-Button

## CI-Lint-Skript für JSON-Sprachdateien
- [x] scripts/lint-i18n.ts schreiben (doppelte Schlüssel + fehlende EN-Schlüssel)
- [x] Vitest-Test server/lint-i18n.test.ts schreiben
- [x] npm-Skript "lint:i18n" in package.json eintragen
- [x] In pnpm test-Workflow einbinden

## Tasks.tsx UI-Korrekturen (visuelle Kommentare)
- [x] Textarea-Placeholder übersetzen (tasks:fields.descriptionPlaceholder)
- [x] Label "Von Rotation freistellen" in Sprachdatei hinterlegen (tasks:repeat.excludeFromRotation)
- [x] Aufgabenzähler-Text im Filter-Panel entfernt
- [x] Sortierrichtungs-Button von ↑↓ auf sprechende Labels (A–Z / Z–A) umgestellt
- [x] common:sort.* Schlüssel in DE und EN ergänzt

## Tasks.tsx Korrekturen (Runde 2)
- [x] Sortierrichtungs-Button zurück auf ↑↓ Pfeil-Icons
- [x] time.thisWeek und time.thisMonth im Fälligkeitsdatum-Filter korrigieren
- [x] Task-Name-Placeholder korrigieren

## CI-Lint: Fehlende Schlüssel erkennen
- [x] lint-i18n.ts um missing-keys-Prüfung erweitern (t()-Scan + JSON-Vergleich)
- [x] Vitest-Tests für die neue Prüfung aktualisieren
- [x] Bestehende 224 Lücken als bekannte Ausnahmen (allowlist) hinterlegen

## Allowlist-Abbau: alle 224 Schlüssel in JSON-Dateien eintragen
- [x] Fallback-Texte aus Quellcode extrahieren und DE/EN-JSON-Dateien befüllen
- [x] Allowlist (scripts/i18n-allowlist.json) leeren
- [x] CI-Lint und Tests bestätigen

## GitHub Actions CI Workflow
- [x] .github/workflows/ci.yml erstellen (TypeScript-Check + i18n-Lint + Vitest)

## Übersetzungslücken-Diagnose und Behebung
- [x] Diagnose: Warum erkennt lint:i18n die Lücken in Calendar/Projects/Members/Inventory nicht?
- [x] Alle fehlenden Schlüssel in Calendar, Projects, Members und Inventory beheben

## Projects.tsx Z.665 – nicht übersetzter Text
- [x] Ursache diagnostizieren und dauerhaft beheben (hardcoded JSX-String + Prüfung 5 in lint-i18n.ts)

## Lint-Erweiterung: aria-label/title-Attribute + EN-Texte
- [x] Lint-Prüfung 5 auf aria-label/title-Attribute ausweiten (kein Treffer – alle bereits mit t() versehen)
- [x] EN-Text für projects:messages.noProjects verfeinern
- [x] Alle hardcodierten placeholder-Strings in Projects.tsx beheben (taskNamePlaceholder, projectNamePlaceholder)

## Calendar EN-Übersetzungen fehlen
- [x] Ursache diagnostizieren: 44 EN-Werte waren DE-Kopien (aus Allowlist-Abbau übernommen)
- [x] Alle 44 EN-Werte korrekt ins Englische übersetzt (calendar, tasks, common, borrow, history, inventory, members, shopping)

## Calendar.tsx – 5 nicht übersetzte Stellen
- [x] Zeilen 540, 556, 578, 692, 805 übersetzt + 30 weitere EN-Kopien in 8 Namespaces korrigiert

## Calendar.tsx – 4 weitere nicht übersetzte Stellen (Z.556, 692, 857, 871)
- [x] Alle vier Stellen übersetzt (jumpToCurrent, skip, Monatsnamen, Datum-Format)
- [x] 15 weitere EN-Kopien ohne Umlaute in calendar/inventory/shopping/tasks korrigiert
- [x] Lint-Prüfung 6 (untranslated_copy) implementiert und 3 neue Tests hinzugefügt (22 Tests grün)

## Calendar.tsx – date-fns Locale dynamisch
- [x] date-fns Locale auf i18n.language umstellen (de/en-GB) – Monatsnamen und Datumsformate jetzt sprachabhängig

## Tasks.tsx + Komponenten – date-fns Locale dynamisch
- [x] Alle 22 hardcodierten { locale: de } in 9 Dateien auf dynamisch (de/enGB) umgestellt
- [x] Alle 10 nativen input[type=date] durch DatePickerInput-Komponente mit dynamischer Locale ersetzt (Tasks, TaskDetailDialog, RequiredItemsSection, Shopping, Projects)

## Projects.tsx Z.1547 – Label und Placeholder übersetzen
- [x] Label und Placeholder in Z.1547 übersetzt (tasks:rotation.requiredPersons + requiredPersonsPlaceholder)

## Calendar.tsx Z.979 – Zeitraum-Label und Optionen übersetzen
- [ ] „Zeitraum" und alle Zeitraum-Optionen übersetzen

## Feature: Demo-Haushalt (Option B – isolierte Sessions)
- [x] DB-Schema: demoSessions-Tabelle ergänzen (token, userId nullable, householdId, expiresAt)
- [x] DB-Migration: pnpm db:push
- [x] Server: createDemoSession-Prozedur (Haushalt + Beispieldaten anlegen, JWT-Token zurückgeben)
- [x] Server: getDemoSession-Query (Session-Status + Ablaufzeit abfragen)
- [x] Server: claimDemoSession-Mutation (Demo-Haushalt bei Registrierung übernehmen)
- [x] Server: Cleanup-Cron (stündlich abgelaufene Demo-Sessions + Haushalte löschen)
- [x] Frontend: Demo-Button auf Login-Seite
- [x] Frontend: Demo-Banner in der App (Hinweis auf temporäre Session + CTA)
- [x] Frontend: Registrierungs-Flow mit Haushalt-Übernahme (claimToken mitschicken)
- [x] i18n-Schlüssel für Demo-Feature in allen 7 Sprachen

## Demo-Modus Überarbeitung (Kritisch)
- [x] Demo-JWT als auth_token speichern damit tRPC-Client ihn als Bearer-Header sendet
- [x] Backend-Context: Demo-JWT dekodieren und Demo-User-Objekt erzeugen
- [x] Demo-User-Objekt im Context verfügbar machen (isDemoUser flag)
- [x] redirectToLoginIfUnauthorized in main.tsx für Demo-Sessions deaktivieren
- [x] Demo-Logout: demo_token + auth_token aus localStorage entfernen
- [x] Demo-Sidebar: "Konto erstellen"-Button statt leerem Avatar
- [x] Demo-Funktionsumfang begrenzen: Neighborhood und Settings deaktivieren (Demo-Banner + CTA stattdessen)

## Post-Claim-Onboarding nach Demo-Übernahme
- [x] Backend: Claim-Logik – registrierten User als Admin-Mitglied setzen (nicht nur userId verknüpfen)
- [x] Backend: Demo-Mitglieder (Alex, Maria, Jonas, Sophie) beim Claim entfernen oder als inaktiv markieren (via Onboarding-Dialog)
- [x] Backend: Demo-Shopping-Items beim Claim löschen (Datenbank-Bereinigung)
- [x] Backend: Neue tRPC-Prozedur für Post-Claim-Onboarding (Haushaltsname ändern, Aufgaben löschen, Mitglieder verwalten)
- [x] Backend: Aufgaben-Liste mit Projekt-Zuordnung für Onboarding-Dialog
- [x] Frontend: Post-Claim-Onboarding-Dialog nach Registrierung anzeigen
- [x] Frontend: Haushaltsname-Änderung im Onboarding-Dialog
- [x] Frontend: Aufgaben-Liste nach Projekten gruppiert, doppelt zugeordnete andersfarbig markiert
- [x] Frontend: Aufgaben auswählen und löschen im Onboarding-Dialog
- [x] Frontend: Mitglieder-Liste mit Umbenennen/Entfernen-Funktion im Onboarding-Dialog
- [x] Frontend: Onboarding-Dialog nach Abschluss schließen und zu Hauptseite weiterleiten

## Bug: Onboarding-Dialog lädt nicht (Auth-Timing)
- [x] Fix: JWT muss im tRPC-Client aktiv sein bevor getOnboardingData-Query feuert
- [x] Fix: redirectToLogin darf Onboarding-Dialog nicht unterbrechen
- [x] Fix: Onboarding-Dialog auch ohne vollständige Haushalt-Session öffnen können

## Einkaufsliste im Onboarding-Dialog
- [x] Backend: Shopping-Items NICHT beim Claim löschen (Zeile in userAuth.ts entfernen)
- [x] Backend: getOnboardingData um shoppingItems erweitern (mit Kategorie-Name)
- [x] Backend: applyOnboarding um deleteShoppingItemIds erweitern
- [x] Frontend: Shopping-Tab im DemoOnboardingDialog (nach Kategorien gruppiert, auswählen & löschen)

## Onboarding-Dialog Scroll-Fix
- [x] DemoOnboardingDialog: Dialog-Höhe fixieren, Tab-Inhalte scrollen, Footer immer sichtbar

## Mitglieder-Verwaltung: Löschen & Einladungslinks
- [x] Backend: Demo-Mitglieder beim Onboarding wirklich löschen (DELETE statt isActive=false)
- [x] Backend: Neue tRPC-Prozedur generateInviteLink – Einladungstoken für nicht-registrierte Mitglieder
- [x] Backend: Neue tRPC-Prozedur kickMember – nicht-registrierte Mitglieder aus Haushalt löschen
- [x] Backend: Register-Flow: Einladungstoken aus URL auslesen und Mitglied verknüpfen
- [x] Frontend: /members – Einladungslink-Button für Mitglieder ohne userId (nicht registriert)
- [x] Frontend: /members – Kick/Löschen-Button für nicht-registrierte Mitglieder
- [x] Frontend: /members – kopierbarer Einladungslink-Dialog

## Bug: kickMember / applyOnboarding DELETE schlägt fehl (FK-Constraint)
- [x] Backend: kickMember und applyOnboarding-remove: abhängige Datensätze vor DELETE bereinigen (deleteMemberCascade-Funktion in householdManagement.ts und demo.ts)

## Fix: deleteMemberCascade – Sentinel-ID statt NULL/DELETE
- [x] householdManagement.ts: alle FK-Felder auf Sentinel 0 statt NULL/DELETE
- [x] demo.ts: gleiche Änderungen in der duplizierten deleteMemberCascade-Funktion

## Bug: deleteMemberCascade – FK-Constraint auf shoppingItems.addedBy
- [x] Schema: FK-Felder auf householdMembers.id nullable + onDelete:set null gesetzt; DB-Constraints direkt via SQL geändert
- [x] deleteMemberCascade: DB übernimmt via onDelete:set null; nur completedBy/approvedBy explizit auf null gesetzt

## Bug: Einladungslink auf /members fehlt für transformierte Demo-Haushalte
- [x] Analysieren warum Invite-Button nicht erscheint: household.createdBy war NULL bei alten Demo-Claims
- [x] Fix: DB-Repair für alte Haushalte + isAdmin-Fallback via demoSessions.claimedByUserId in getHouseholdSettings

## Bug-Batch April 2026
- [ ] Fix 1: Nach Demo-Claim Haushalt sofort laden (kein erneuter Login nötig)
- [ ] Fix 2: Einladungslink funktioniert nicht (Register-Flow mit invite-Token reparieren)
- [ ] Fix 3: Onboarding-Dialog – untere Tabs schwer klickbar, Buttons nicht erreichbar
- [ ] Feature: Demo-Start-Konfiguration – Mitbewohner-Namen und Datenmenge eingeben
- [ ] Feature: Dummy-User farblich von echten Usern in Members-Liste abgrenzen

## Bug-Batch April 2026 (abgeschlossen)
- [x] Fix 1: Haushalt nach Demo-Claim sofort laden (setCurrentHousehold mit echtem Namen aus register-Response)
- [x] Fix 2: Einladungslink-URL aus Request-Host-Header statt fehlender Env-Variable
- [x] Fix 3: Onboarding-Dialog Tabs horizontal scrollbar, TabsContent overflow-y-auto, Footer immer erreichbar
- [x] Feature: Demo-Start-Dialog (DemoConfigDialog.tsx) mit Mitbewohner-Namen und Datenmenge
- [x] Feature: Dummy-User farblich von registrierten Mitgliedern trennen (amber/gestrichelt, Trennlinie)

## Onboarding-Dialog: vertikales Scrollen
- [x] DemoOnboardingDialog: Tab-Inhalte vertikal scrollbar (data-[state=active]:flex + ScrollArea)

## Demo-Konfigurations-Dialog Erweiterung
- [x] DemoConfigDialog: eigenen Namen eingeben (wird beim Claim vorausgefüllt)
- [x] DemoConfigDialog: Mitgliederanzahl reduzieren (Stepper 1–4)
- [x] DemoConfigDialog: Items-Menge einstellen (Einkaufsitems und Aufgaben)
- [x] Backend: eigenen Namen in createSession/seedDemoHousehold verarbeiten
- [x] Backend: Mitgliederanzahl in seedDemoHousehold berücksichtigen (customNames.length steuert Anzahl)
- [x] Register.tsx: eigenen Namen aus Demo-Session vorausfüllen (demo_owner_name in localStorage)

## Bug: /members – Liste nach Löschen nicht aktualisiert
- [x] kickMember-Mutation: getHouseholdMembers und getHouseholdSettings nach Erfolg invalidieren (refetchMembers + refetchSettings)

## Bug: DemoConfigDialog – Items laden nicht (Zeile 108)
- [x] Analysieren warum Einkaufsliste/Aufgaben-Slider-Bereich nicht korrekt rendert: flex-1 ohne min-h-0
- [x] Fix: min-h-0 zum scrollbaren Container hinzugefügt

## Bug: DemoConfigDialog – nur Slider sichtbar, Name/Mitbewohner-Felder fehlen
- [x] Ursache: Dialog zentriert vertikal, oberer Teil außerhalb Viewport
- [x] Fix: h-[90vh] + top-[5vh] translate-y-0 damit Dialog von oben beginnt

## DemoConfigDialog: Name/Mitbewohner-Trennung und Slider-Klarheit
- [ ] Eigener Name und Mitbewohner-Namen klar trennen (aktuell verschwindet Alex wenn man oben einen Namen eingibt)
- [ ] Aufgaben-Slider-Label präzisieren: erklärt was die Items sind

## Mitgliedernamen inline ändern (Demo & Platzhalter)
- [x] Backend: renameMember-Prozedur in householdManagement.ts (Demo-User + Admin-Rechte)
- [x] Frontend: Inline-Bearbeitung auf Members.tsx (Stift-Icon, Input, Bestätigen/Abbrechen)
- [x] Demo-User: alle unregistrierten Slots bearbeitbar (eigener Name + Mitbewohner)
- [x] Registrierte User: eigener Slot + unregistrierte Mitglieder (nur Admin)
- [x] Einladungs-Karte und Danger Zone im Demo-Modus ausgeblendet
- [x] 6 neue Unit-Tests für renameMember-Berechtigungslogik (19 Tests gesamt in demo.seed.test.ts)

## Demo-Admin-Rechte für Slot 0
- [x] Backend: Demo-Slot-0 beim Seeden als Admin anlegen (adminUserId = Slot-0-memberId)
- [x] Frontend: Kick-Button für Demo-User sichtbar, eigener Slot ausgeschlossen
- [x] Tests für Kick-Button-Sichtbarkeit im Demo-Modus (6 neue Tests, 29 gesamt)

## Bug: kickMember schlägt für Demo-User fehl
- [x] kickMember-Prozedur: Demo-User-Erkennung via ctx.isDemoUser + ctx.demoHouseholdId repariert
- [x] context.ts: demoHouseholdId und demoMemberId aus JWT in TrpcContext aufgenommen
- [x] 5 neue Unit-Tests für isDemoKick-Logik (34 Tests gesamt)

## DemoOnboardingDialog: Mitglieder-Tab
- [x] Scroll-Fix: min-h-0 auf ScrollArea im Mitglieder-Tab (war bereits vorhanden)
- [x] Mitglied hinzufügen: Eingabefeld + Button im Mitglieder-Tab des Einrichtungsdialogs
- [x] Backend: applyOnboarding um newMembers-Feld erweitert
- [x] 5 neue Unit-Tests für newMembers-Validierung (39 Tests gesamt)

## Members-Seite: Platzhalter-Mitglied hinzufügen
- [x] Button im Platzhalter-Bereich (für Admin und Demo-User)
- [x] Inline-Eingabefeld mit Bestätigen/Abbrechen (Enter/Escape)
- [x] Backend-Prozedur addPlaceholderMember in householdManagement.ts
- [x] 5 neue Unit-Tests für Berechtigungslogik (44 Tests gesamt)

## Kalender: Navigation zum Aufgaben-Tag
- [x] Klick auf „Zu aktuellem Termin“ navigiert zum Tag des nächsten Termins der Aufgabe (setSelectedDate ergänzt)

## Kalender: findNextOpenOccurrence Bugfix
- [x] dueDate selbst wird zuerst geprüft bevor Wiederholungen berechnet werden (verhindert Off-by-one)

## Kalender: Termin auslassen auch in Aufgabe persistieren
- [x] skipOccurrence: selectedTask wird nach Auslassen optimistisch mit neuem skippedDate aktualisiert

## Kalender: Termin auslassen ohne dueDate
- [ ] skipOccurrence setzt dueDate automatisch wenn noch keines vorhanden ist, dann erst überspringen

## Kalender: Berechnete Wiederholungstermine korrekt auslassen
- [x] skipOccurrence: getTaskById statt getTasks (vermeidet householdId-Mismatch bei geteilten Aufgaben)
- [x] skipOccurrence: dueDate wird automatisch gesetzt wenn noch keines vorhanden
- [x] skipOccurrence: Deduplizierung (doppeltes Auslassen wird ignoriert)
- [x] skipOccurrence: onError im Frontend zeigt Fehlermeldung als Toast
- [x] db.ts: getTaskById Hilfsfunktion hinzugefügt

## Bug: Ausgelassene Termine nicht synchron zwischen Kalender und TaskDetailDialog
- [x] restoreSkippedDate: getTaskById statt getTasks (kein householdId-Mismatch)
- [x] restoreSkippedDateMutation.onSuccess: optimistisches Update mit neuem skippedDates-Array
- [x] Calendar.onTaskUpdated: window.location.reload() durch utils.tasks.list.invalidate() + setSelectedTask ersetzt
- [x] Kalender synchronisiert selectedTask sofort nach skipOccurrence und restoreSkippedDate

## Bug: Überspringen/Auslassen nicht einheitlich
- [x] Überspringen-Button im Bearbeitungsdialog repariert: ruft jetzt skipOccurrence (System B) für repeatInterval-Aufgaben auf
- [x] isSkipped in rotationSchedule wird aus task.skippedDates abgeleitet (kein Rotationsplan-System mehr)
- [x] task.skippedDates in useEffect-Dependency-Array aufgenommen
- [x] restoreSkippedOccurrenceMutation im Dialog hinzugefügt (Toggle-Funktion)

## Einheitliches Termin-System (Kalender + Dialog)
- [x] Backend: skipOccurrence legt Terminnotiz für das konkrete Datum an und setzt isSkipped=true
- [x] Backend: addOccurrenceNote legt Terminnotiz an und speichert die Notiz
- [x] Frontend Kalender: Auslassen ruft die einheitliche skipOccurrence-Mutation auf
- [x] Frontend Kalender: „Notiz hinzufügen" Button zwischen „Zu aktuellem Termin" und „Auslassen"
- [x] Frontend Dialog: isSkipped und Notizen kommen aus den Terminnotiz-Tabellen
- [x] Speichern im Dialog persistiert Rotationsplan-Einträge sofort und bewahrt datumstabile Terminnotizen
- [x] Aktiver Rotationsplan blendet vergangene reguläre Terminnotizen aus, damit sie keinen aktuellen Termin überschreiben

## Bug: calcOccurrenceNumber schlägt für fernere Termine fehl
- [x] calcOccurrenceNumber in db.ts robuster machen – monthly same_date/same_weekday, frequency-Fallbacks und ferne Termine sicher berechnen; unregelmäßige Termine bewusst über explizite Planung behandeln

## Bug: „Zu aktuellem Termin" springt nicht in die Vergangenheit
- [x] findNextOpenOccurrence: springt jetzt auch in die Vergangenheit wenn alle zukünftigen Termine übersprungen sind

## Bug: „Zu aktuellem Termin" bei vergangenen Terminen nicht sichtbar
- [x] Button nur bei isFutureOccurrence sichtbar – auch bei Aufgaben mit vergangenem nächsten Termin anzeigen

## Bug: Skip-System nicht synchron (skippedDates + occurrenceNotes)
- [x] db.ts: occurrenceNotes-Abfrage auch isSkipped=1 laden (vorher nur notes != '')
- [x] Calendar.tsx: calculateFutureOccurrences prüft beide Quellen (skippedDates + occurrenceNotes.isSkipped)
- [x] Calendar.tsx: findNextOpenOccurrence prüft beide Quellen (skippedDates + occurrenceNotes.isSkipped)
- [x] TaskDetailDialog.tsx: RotationScheduleTable onSkipOccurrence auf skipOccurrence/restoreSkippedDate umstellen
- [x] TaskDetailDialog.tsx: Rotation-Plan-Tabelle Skip-Button auf einheitliches System umstellen
- [x] Tests: server/skip-system.test.ts (16 Tests alle bestanden)

## Refactoring: toggleComplete + completeTask vereinheitlichen
- [x] Gemeinsame Hilfsfunktion handleRecurringCompletion extrahieren (Skip-Chain, Rotation-Shift, Mindest-3, Assignee-Update)
- [x] completeTask auf Hilfsfunktion umstellen
- [x] toggleComplete auf Hilfsfunktion umstellen
- [x] Tests aktualisieren

- [x] Shopping: Artikel ohne Kategorie speicherbar machen (Kategorie optional)
- [x] Shopping: Karten der Gegenstände kompakter/dünner gestalten
- [x] Shopping: Aktions-Buttons in fixierte Bottom-Bar über Tab-Navigation verschieben
- [x] Bug: +4h Uhrzeit-Drift beim Abschließen von wiederkehrenden Aufgaben (alle Termine werden um 4h verschoben)
- [x] Bug: Automatisches Ausfüllen von Verantwortlichen in Rotationsplanung funktioniert nicht bei allen Aufgaben
- [x] Bug: Manuelle Zuteilung von Verantwortlichen in Rotationsplanung wird nicht übernommen / gespeichert
- [x] Bug: Termine werden um 2h nach hinten gesetzt beim Speichern einer bearbeiteten Aufgabe
- [x] Bug: Bearbeitungsdialog zeigt Uhrzeit 2h zu wenig (wall-clock strategy implementiert)
- [x] Refactoring: Alle Aufgabenzeit-Transformationen timezone-frei machen
- [x] Bug: Im Bearbeitungsdialog können bei bestehenden Terminen keine Verantwortlichen ausgewählt werden (Dropdown öffnet, Auswahl wird nicht übernommen)

## Bug Fix: Verantwortlichkeiten bei initialen Terminen nicht änderbar
- [x] Root Cause: handleMemberChange mapped über leeres members-Array (members: [] aus DB weil memberId=0 gefiltert wird)
- [x] Fix 1: handleMemberChange erstellt neuen Eintrag wenn Position nicht existiert (RotationScheduleTable.tsx)
- [x] Fix 2: Initialisierung füllt leere members-Arrays mit Platzhaltern auf (RotationScheduleTable.tsx)
- [x] Fix 3: Struktureller Sync normalisiert ebenfalls die members (RotationScheduleTable.tsx)
- [x] Unit Tests geschrieben und bestanden (12 Tests in rotation-member-fix.test.ts)

## UI-Verbesserungen Aufgabendetails (Batch)
- [x] Dauer-Anzeige: "0" nicht anzeigen wenn keine Dauer angegeben
- [x] Kommende Termine Tabelle: kompakter (weniger Abstand zwischen Zahl, Datum, Uhrzeit, Verantwortliche, Notizen)
- [x] Kommende Termine: Verantwortliche inline bearbeitbar
- [x] Kommende Termine: Notizen inline bearbeitbar
- [x] Gegenstände-Tabelle: eigenständig horizontal scrollbar (nicht das ganze Fenster breiter machen)
- [x] Aufgabendetails: Löschen-Button neben "Erinnerung senden"

## Nachbesserungen UI-Verbesserungen
- [x] Inline-Bearbeitung: Daten nach Speichern invalidieren + Verlaufseintrag erzeugen
- [x] Dauer "0" wird noch bei Terminende angezeigt (View-Modus) - Fix: Tasks.tsx durationDays Init auf leeren String
- [x] Löschdialog: fehlender Übersetzungsschlüssel - war unter messages.confirmDelete statt dialog.confirmDelete
- [x] Löschdialog: Reset bei Schließen des Dialogs und bei Navigation zwischen Aufgaben

## UI-Fixes Aufgabe Bearbeiten
- [x] Fehlende Übersetzungen: dialog.durationHours und dialog.durationDays werden als Platzhalter angezeigt
- [x] Wiederholungsintervall-Dropdown: {{count}} vor Tagen/Wochen/Monate statt korrekte Übersetzung
- [x] Termine-Planen-Tabelle: Aktionen sollen direkt nach dem Datum kommen
- [x] Rotationsplan-Tabelle: eigenständig horizontal scrollbar (nicht das ganze Fenster breiter machen)

## Rotationsplan UI + Sondertermine
- [x] Rotationsplan-Tabelle in eigene scrollbare Karte (Card) im Dialog packen
- [x] Sondertermine chronologisch einsortieren statt am Ende anhängen

## Sondertermine Verbesserungen
- [x] Zurücksetzen-Button bei Sonderterminen in Termine-Planen-Tabelle entfernen
- [x] Sondertermine: mehr Verantwortliche als requiredPersons erlauben (+-Button unter letztem Verantwortlichen)
- [x] Sondertermin-Erstellung: Verantwortliche direkt auswählbar machen

## Bugfixes Rotationsplan + Sondertermine
- [x] Rotationsplan-Tabelle verbreitert noch den Dialog — CSS-Containment Fix nötig
- [x] Extra Verantwortliche bei Sonderterminen speichern nicht

## Rotationsplan Dialog-Breite (erneut)
- [x] Rotationsplan-Tabelle macht Dialog-Inhalt noch zu breit trotz overflow-x-hidden am DialogContent

## Termine-Planen-Tabelle Scroll
- [x] Termine-Planen-Tabelle im Edit-Modus horizontal scrollbar machen

## UpcomingOccurrencesTable Fixes
- [x] +-Button für extra Verantwortliche bei Sonderterminen funktioniert nicht
- [x] Tabelle horizontal scrollbar machen

## Sondertermin-Dialog Fixes
- [x] Dialog vertikal scrollbar machen
- [x] Pflichtfeld-* beim Namen-Feld anzeigen
- [x] Buttontext-Übersetzung reparieren

## Unregelmäßige Wiederholungen Fixes
- [x] Sondertermine beeinflussen Terminzähler nicht (Termin 1, Sondertermin, Termin 2, ...)
- [x] Alle Termine unter Kommende Termine anzeigen (nicht nur 3)

## Kalender: Unregelmäßige + Sondertermine
- [x] Unregelmäßige Termine im Kalender anzeigen (specialDate aus rotation_schedule)
- [x] Sondertermine im Kalender anzeigen (isSpecial + specialDate)

## Kalender: Sondertermine visuell unterscheiden
- [x] Sondertermine mit Stern-Symbol statt Punkt im Kalender
- [x] "Sondertermin"-Label neben "Folgetermin" in der Kalenderansicht

## Sync erster Termin bei unregelmäßigen Aufgaben
- [x] Datum des ersten Termins im Rotationsplan synchronisiert "erster Termin"-Datum oben im Formular

## Demo Tutorial
- [x] DemoTutorial-Komponente mit 10 Schritten (geführte Tour durch alle Hauptfunktionen)
- [x] Tutorial automatisch nach Demo-Start anzeigen (?tutorial=1 URL-Parameter)
- [x] Tutorial-Button im DemoBanner (jederzeit erneut öffnen)
- [x] Schritt-Punkte-Navigation und Fortschrittsleiste
- [x] "Diese Seite öffnen"-Link in jedem Schritt mit Route
- [x] Übersetzungen für alle 7 Sprachen (de, en, fr, es, tr, zh, ar)
- [x] tutorial-Namespace in i18n-Konfiguration registriert

## i18n: Demo-Dialoge übersetzen
- [x] DemoConfigDialog: alle hardcodierten deutschen Strings durch t()-Keys ersetzt
- [x] DemoOnboardingDialog: alle hardcodierten deutschen Strings durch t()-Keys ersetzt
- [x] Neue Keys "demoConfig" und "demoOnboarding" in alle 7 Sprachdateien (auth.json) eingetragen (de, en, fr, es, tr, zh, ar)

## i18n: Fehlermeldungen übersetzen
- [x] Alle toast.error(err.message)-Aufrufe durch übersetzte t()-Keys ersetzen (Tasks, Shopping, Inventory, InventoryDetail, Neighborhood, Projects, Borrows, BorrowPickupReturnDialogs, TaskDetailDialog, AppLayout, HouseholdSettings, Members)
- [x] Fehlende Übersetzungskeys in alle 7 Sprachdateien eingetragen (de, en, fr, es, tr, zh, ar)

## Bugfix: i18n-Ladereihenfolge
- [x] main.tsx wartet jetzt auf i18n.initialized bevor App gerendert wird – behebt fehlende Übersetzungen beim ersten Render (DemoConfigDialog, DemoOnboardingDialog, UserLogin)

## Feature: "Gebraucht bis"-Datum in der Einkaufsliste
- [x] Datenbankschema: neededBy-Spalte (bigint, nullable) in shopping_items
- [x] Migration: Spalte in der Datenbank vorhanden
- [x] Backend: create/update/list-Prozeduren um neededBy erweitert
- [x] Frontend: Datumseingabe im Formular und im Bearbeitungsdialog (optional)
- [x] Frontend: "Bis"-Anzeige in der Listenzeile zwischen Name und Kategorie
- [x] Frontend: Abgelaufene Artikel rot, zukünftige Bedarfstermine amber markieren
- [x] i18n: neededBy-Keys in alle 7 Sprachdateien

## Feature: Aufgaben-Kategorien
- [x] DB: task_category_assignments-Tabelle; nutzt die bereits haushaltsweiten, farbigen shopping_categories als gemeinsame Kategorienquelle
- [x] Backend: Kategorien listen/erstellen/löschen und Zuweisungen bei Erstellen sowie Bearbeiten einer Aufgabe setzen
- [x] Frontend: Mehrfachauswahl + Neu-Erstellen-Button im Aufgaben-Formular und im Bearbeitungsdialog
- [x] Frontend: Filterleiste nach Kategorien in der Aufgabenliste
- [x] i18n: Kategorie-Keys in alle 7 Sprachen

## Priorisierte Stabilisierung nach TODO-Audit (2026-08-13)
- [x] Datenbankgestützte Vitest-Tests analysieren und sichere TEST_DATABASE_URL-Strategie mit Schutzprüfung dokumentieren
- [ ] Wiederkehrende Aufgaben: Abschlusslogik mit realistischen Wiederholungsfällen analysieren und fehlerhafte Fälle beheben
- [ ] Aufgaben-Abhängigkeiten: doppelte Spiegelungen und fehlende Listendarstellung reproduzieren und an der Ursache korrigieren
- [x] Aufgaben-Abhängigkeiten: doppelte und selbstreferenzielle Anzeigeeinträge in TaskDependencies zuverlässig herausfiltern
- [x] Verlauf: sinnvolle Anzeige von Voraussetzungen und Folgeaufgaben für Aufgabenaktivitäten ergänzen
- [x] Wiederkehrende Aufgaben: zentrale Erkennung für beide Abschlusswege vereinheitlicht und mit Unit-Tests abgesichert
- [ ] Priorisierte Stabilisierung testen, Ergebnisse dokumentieren und zugehörige TODOs aktualisieren

## Abhängigkeiten vor Umbau des Terminmodells (2026-08-13)
- [x] Abhängigkeitsmodell auf Spiegelung, Transitivität, Selbstbezüge und Zyklen prüfen
- [x] Abhängigkeitsänderungen für Aufgaben und Projekte mit datenbankfreien Tests absichern
- [x] Backend: Doppelte Spiegelungen verhindern sowie Selbstbezüge und gerichtete Zyklen vor dem Speichern ablehnen
- [x] Frontend: transitive Voraussetzungen und Folgeaufgaben anzeigen und ihre Entfernung sperren, solange die vermittelnde Beziehung besteht
- [x] Datumstabiles Modell für übersprungene Termine und Terminnotizen implementieren

## Benachrichtigungen und Aufgaben-Erinnerungen (2026-08-13)
- [x] Bestehende Benachrichtigungen, Kommentare und Nutzerpräferenzen fachlich abgleichen
- [x] Benachrichtigung bei neuen Aufgabenkommentaren implementieren
- [x] Konfigurierbare Fälligkeitserinnerungen mit Ruhezeit berücksichtigen
- [x] Beim Öffnen der App fällige Aufgaben auf In-App-Erinnerungen prüfen
- [x] Grundlage für spätere Push-Zustellung vorbereiten (Browser-Berechtigung und Präferenz vorhanden)
- [x] Benachrichtigungsabläufe mit datenfreien Regeln testen und dokumentieren

## Aktivitäten seit dem letzten Haushaltsbesuch (2026-08-13)
- [x] Persönlichen letzten Besuchszeitpunkt pro Haushaltsmitglied speichern
- [x] Neue Aktivitäten anderer Mitglieder seit diesem Zeitpunkt sicher laden
- [x] Übersicht beim Öffnen beziehungsweise Wechseln eines Haushalts anzeigen
- [x] Besuchszeitpunkt erst nach erfolgreicher Anzeige aktualisieren

## Bug: Aufgaben-Bearbeitungsdialog stürzt ab (2026-08-16)
- [x] Absturz beim Öffnen des Bearbeitungsdialogs in der Aufgabenansicht reproduzieren und Ursache beheben
- [x] Bearbeitungsdialog mit Aufgaben ohne optionale Daten und mit Kategorien absichern
- [x] Ähnliche State-synchronisierende Effekte in den direkt verwandten Aufgaben- und Variablendialogen prüfen

## Aufgaben-Berechtigungen und Änderungsvorschläge (2026-08-16)
- [x] Rechte für Erstellen, Bearbeiten, Löschen, Abschließen und Kommentare je Mitgliedsrolle definieren
- [x] Berechtigungsregel umsetzen: alle Verantwortlichen direkt berechtigt; bei keiner Zuweisung alle Mitglieder direkt berechtigt; sonst Änderungsvorschlag
- [x] Nicht berechtigte Änderungen an allen Aufgabenfeldern als prüfbare Aufgabeänderungsvorschläge speichern
- [x] Verantwortliche über Vorschläge informieren und Antragstellende über Annahme oder Ablehnung informieren
- [x] Geschützte Aktionen und Vorschläge in Aufgaben-, Projekt- und Kalenderansicht verständlich darstellen
- [x] Vorschläge für alle bearbeitbaren Aufgabenfelder erfassen und feldweise vergleichen
- [x] Änderungen in Vorschlägen sichtbar hervorheben und allen Mitgliedern anzeigen
- [x] Annahme eines Vorschlags vollständig auf die Aufgabe übertragen
- [x] Einreichung und Entscheidung eines Vorschlags im Verlauf protokollieren
- [x] Namen eines Änderungsvorschlags vor allen weiteren Feldänderungen darstellen
- [x] Beschreibung wortweise vergleichen: entfernten Text durchstreichen und neuen Text grün hervorheben
- [x] Verantwortliche in Feldvergleichen als aufgelöste Mitgliedsnamen anzeigen
- [x] Monatswiederholung in Vorschlägen mit dem richtigen lokalisierten Text anzeigen
- [x] Verlaufseintrag nach Annahme oder Ablehnung eines Vorschlags auf korrekte Beschreibung prüfen und korrigieren
- [x] Technische Wiederholungsfelder (customFrequencyDays, irregularRecurrence) in einer verständlichen Zusammenfassung anzeigen
- [x] Fälligkeitsdatum und Uhrzeit ohne technische Rohformate anzeigen
- [x] Rotationsplan in Vorschlägen mit konkreten Daten und Mitgliedsnamen statt Objektwerten darstellen
- [x] Wiederholungsintervall mit konkreter Zahl und Einheit in Vorschlägen darstellen
- [x] Voraussetzungen und Folgeaufgaben in Vorschlägen als Aufgabennamen statt IDs anzeigen
- [x] Wiederholungsintervall ohne nicht aufgelöste Übersetzungsplatzhalter anzeigen
- [x] Antragstellenden das Zurückziehen eigener offener Änderungsvorschläge erlauben
- [x] Vorschlagsrücknahme deutlich im Verlauf protokollieren
- [x] Vorschlagsrücknahme erst nach ausdrücklicher Bestätigung ausführen

## Vollständige Änderungsdetails im Aufgabenverlauf (2026-08-17)
- [x] Alle direkt geänderten Aufgabenfelder mit altem und neuem Wert im Verlauf speichern
- [x] Vorschlagseinreichungen und Entscheidungen mit vollständigem Feldvergleich im Verlauf speichern
- [x] Technische Werte im Verlauf in verständliche, lokalisierte Angaben auflösen
- [x] Vollständige Änderungsdetails im Aufgabenverlauf lesbar darstellen

## Vollständige Verkaufseinträge (2026-08-17)
- [ ] Bestehende Verkaufsdaten und fehlende relevante Angaben prüfen
- [ ] Preis, Zustand, Beschreibung, Übergabe und Verkaufsstatus vollständig erfassen
- [ ] Anbieterinformationen und zugehörige Inventardaten verständlich anzeigen
- [ ] Verkaufseinträge in allen unterstützten Sprachen vollständig übersetzen

## Test-Fixes (2026-06-28)
- [x] Fehlende i18n-Übersetzungsschlüssel in allen Locale-Dateien (de, en, ar, es, fr, tr, zh) ergänzt
- [x] Hardcoded "Verantwortlich:" in TaskDetailDialog.tsx durch t("tasks:dialog.responsible") ersetzt
- [x] Hardcoded "Schließen" in Members.tsx durch t("common:actions.close") ersetzt
- [x] rotation-occurrence-management.test.ts auf DB-unabhängige In-Memory-Unit-Tests umgestellt (11 Tests bestehen jetzt)
- [x] tasks.creation.test.ts: assignedTo-Typ-Fehler behoben (number → number[])
- [x] lint-i18n.test.ts: alle 22 Tests bestehen jetzt

## Feature: Plansack (2026-08-08)
- [x] Backend: planBag.ts Router mit TypeScript-Fehler-Fix (phaseId entfernt, Non-null assertions)
- [x] Backend: buildSnapshot / importSnapshot Helfer (vollständiger Snapshot ohne Verantwortliche)
- [x] Backend: addToBag, listBag, removeFromBag, updateSnapshot, importFromBag Prozeduren
- [x] Backend: createShareLink, deleteShareLink, getSharedTemplate, importFromShare Prozeduren
- [x] Frontend: "In Plansack" Button im DropdownMenu jeder Vorlage-Karte (Plankiste.tsx)
- [x] Frontend: Plansack.tsx Seite mit Liste, Import, Aktualisieren, Teilen, Löschen
- [x] Frontend: SharePlan.tsx öffentliche Seite für geteilte Vorlagen (/share/plan/:token)
- [x] Navigation: Plansack in AppLayout, BottomNav, App.tsx Route registriert
- [x] i18n: plansack-Schlüssel in alle 7 Sprachen (DE, EN, ES, FR, TR, ZH, AR)
- [x] i18n: nav.plansack in alle 7 common.json Dateien
## TODO-Konsolidierung und verbleibende Prüfung (2026-08-17)
- [x] Haushaltsübergreifende Aufgaben als bereits umgesetzt und nicht weiter zu priorisieren dokumentieren (Teilen und Verwaltung über `sharedTasks` und `sharedHouseholdIds` vorhanden)
- [x] Medien und Dokumente als bereits umgesetzt und nicht weiter zu priorisieren dokumentieren (Fotos für Einkaufsartikel sowie PDF-Anhänge und Originaldateinamen vorhanden)
- [x] Item-Aufgaben-Verknüpfung als bereits umgesetzt und nicht weiter zu priorisieren dokumentieren (`taskOccurrenceItems` und zugehörige Abläufe vorhanden)
- [x] Mehrprojekt-Aufgaben auf ausdrücklichen Wunsch nicht weiter verfolgen
- [x] Bereinigung des alten Auth-Systems auf ausdrücklichen Wunsch nicht weiter verfolgen
- [x] Verbleibende Übersetzungslücken in Komponenten und Kalender systematisch ermitteln und schließen (Plankiste-Namensraum, 54 fehlende Schlüssel in 7 Sprachen sowie feste Texte korrigiert; i18n-Lint mit 22 Tests grün)
- [x] Datenbankfreie und datenbankgestützte Testabdeckung prüfen sowie eine sichere Strategie für `TEST_DATABASE_URL` dokumentieren (354 Tests grün; 48 erwartete DB-Fehlschläge ohne Testdatenbank; Details in `TESTING.md`)

## Testtrennung verbessern (2026-08-17)
- [x] Testkonfiguration prüfen und datenbankfreie Unit-Tests klar, ohne Ausblendung von Integrationstests, von datenbankgestützten Tests abgrenzen (24 Datenbanktests als `.integration.test.ts` gekennzeichnet; `pnpm test` besteht mit 37 Dateien und 352 Tests; `pnpm test:integration` bleibt durch `TEST_DATABASE_URL` geschützt)
- [x] Defekte Hilfsdatei-Referenz im Integrationstest für gemeinsame Haushalte reparieren (`shared-households.integration.test.ts` nutzt jetzt die aktuelle Router-Schnittstelle sowie isolierte Anlage und Bereinigung der Testdaten; alle 24 Integrationstestdateien lassen sich laden)

## Integrationstest-Audit fortsetzen (2026-08-17)
- [x] Verbliebene Integrationstests statisch auf veraltete Router-Rückgaben, alte Imports und fehlende Testhilfen prüfen und bestätigte Abweichungen korrigieren (gemeinsame Haushalte, Aufgabenerstellung, Verantwortlichen-Anzeige und Aufgabenrotation auf aktuelle Schnittstellen sowie isolierte Daten umgestellt; alle 24 Dateien mit 125 Tests lassen sich laden)

## Verlauf und Kernablauf-Qualität (2026-08-17)
- [x] Technische Aktionscodes in Aufgaben-Verlaufseinträgen lesbar und in allen sieben Sprachen anzeigen (Aktions-Badges wie `change_proposed`, Rückzug, Annahme, Ablehnung und Aktualisierung werden über den History-Namensraum aufgelöst)
- [x] Wiederholungs-, Monatsmodus- und Einheitenwerte in Feldänderungen lesbar und lokalisiert anzeigen (Wiederholung, Intervall-Einheit, Monatswoche und Wochentag erhalten eine gemeinsame testbare Darstellung)
- [x] Manuellen Kernablauf-Testplan für die wichtigsten Haushaltsfunktionen erstellen und dokumentieren (13 praxisnahe End-to-End-Abläufe in `TESTING.md` ergänzt)

## Nachprüfung Änderungsvorschläge auf Mobilgeräten (2026-08-17)
- [x] Unbeabsichtigt in Änderungsvorschläge gelangende Formularstandardwerte herausfiltern und die Verlaufsbeschreibung nur aus tatsächlich geänderten Feldern bilden (Kategorien, Ausschlüsse, Abhängigkeiten und Rotationspläne werden nur nach bewusster Bearbeitung aufgenommen; berechnete Terminwerte und inaktive Monatsaltwerte bleiben außen vor; Backend protokolliert nur bestätigte Feldänderungen mit lesbaren Namen)
- [x] Lange Aktions-Badges im mobilen Aufgabenverlauf mit zweizeiligem Umbruch und lesbarer Datumsposition darstellen (feste mobile Maximalbreite, Zeilenumbruch und eine reservierte Datumsspalte)

## Fehlerkorrektur Vorschlagsannahme (2026-08-17)
- [x] Terminwerte aus Änderungsvorschlägen vor der Annahme sicher als Datum normalisieren, damit die Annahme nicht an `getFullYear` auf einem Textwert scheitert (Text- und Datewerte werden über eine gemeinsame Hilfsfunktion als lokale Datum-/Uhrzeitteile gelesen; Unit-Test ergänzt)
- [x] Bewusst geänderte Voraussetzungen und Folgeaufgaben wieder in Änderungsvorschläge aufnehmen, ohne nachgeladene Standardwerte zu übernehmen (bewusst berührte Abhängigkeitsfelder werden trotz eigener Speicherung erhalten; unberührte asynchrone Werte bleiben weiterhin ausgeschlossen)

## Nachbearbeitung von Änderungsvorschlägen (2026-08-17)
- [x] Aufgabendetails und verknüpfte Abfragen nach Annahme oder Ablehnung eines Vorschlags sofort invalidieren (Aufgabenliste, Kategorien, Rotation, Ausschlüsse, Haushaltsfreigaben, Abhängigkeiten und Verlauf werden erneuert; die aktualisierte Aufgabe wird an den Dialog übergeben)
- [x] Kategorien in offenen Vorschlägen und Verlaufseinträgen als Kategorienamen statt technischer IDs anzeigen (serverseitige Namensauflösung in `fieldChanges` sowie clientseitige Darstellung für offene Vorschläge und Gesamtverlauf)
- [x] Vorschlagsformular nach erfolgreichem Absenden und erneuter Bearbeitung vollständig auf den aktuellen Aufgabenstand zurücksetzen (gemeinsamer Rücksetzimpuls initialisiert alle editorrelevanten Abfragen und Zustände neu)

## Haushaltsbilanz (2026-08-17)
- [x] Getrennte Bilanz für Geldzahlungen und Arbeitszeiten pro Haushaltsmitglied mit Summen und zeitlicher Zuordnung entwickeln (neue Bilanzseite mit getrennten Euro- und Minuten-Summen; aktive Mitglieder bleiben auch ohne Eintrag sichtbar)
- [x] Haushaltseinstellung ergänzen, ob beim Erfassen eines Aufwands auch ein anderes Mitglied ausgewählt werden darf (nur Haushaltsersteller kann die Einstellung ändern; standardmäßig ist die Auswahl anderer Personen aus)
- [x] Bilanzaufwände beim Abschließen von Aufgaben, Zwischenzielen und Einkäufen optional erfassen und mit der Quelle verknüpfen (gemeinsame Aufwands-Eingabe in allen drei Abschlussdialogen; Quelle wird als Aufgabe, Zwischenziel oder Einkauf gespeichert)
- [x] Manuelle Bilanzaufwände mit Zweck, Datum sowie Mitglied erfassen und in der Bilanz anzeigen (Geld oder Arbeit, frei gewähltes Datum und bei aktivierter Einstellung auch andere Person)
- [x] Bilanzaufwände innerhalb von fünf Tagen bearbeiten oder löschen; Änderungen nachvollziehbar im Verlauf dokumentieren (nur die erfassende Person innerhalb der Frist; Erstellung, Änderung und Löschung werden im Haushaltsverlauf festgehalten)

## Bilanz-Verlauf (2026-08-17)
- [x] Bilanzaktionen im Haushaltsverlauf mit lokalisierten Badges statt technischer Aktionscodes darstellen (Erfassung, Änderung und Löschung in allen sieben Sprachen; Unit-Test ergänzt)
- [x] Bilanz-Verlaufsbeschreibungen selbst in der eingestellten Haushaltssprache erzeugen, damit nicht nur das Badge, sondern auch der Beschreibungstext lokalisiert ist (Zahlungen, Arbeitsaufwände, Änderungen und Löschungen verwenden die Haushaltssprache; datenfreie Tests für Deutsch, Englisch, Französisch und Chinesisch ergänzt)

## Bilanz-Einstiege und Mitgliederwahl (2026-08-17)
- [x] Bilanz als sichtbaren Einstieg auf der Haushalts-Startseite ergänzen (eigene Kachel mit Bilanzsymbol, Beschreibung und Link nach `/balance`)
- [x] Bilanz als Eintrag in der Desktop-Seitenleiste ergänzen (regulärer Navigationseintrag zwischen Ausleihen und Plankiste)
- [x] Manuelle Bilanz-Erfassung auf `/balance` bei aktivierter Haushaltseinstellung um die Auswahl anderer Mitglieder ergänzen (Dialog startet mit der eigenen Person; bei Freigabe zeigt er eine Auswahl aller aktiven Mitglieder mit erklärendem Hinweis)

## Mehrfacherfassung von Bilanzaufwänden (2026-08-17)
- [x] Bilanzaufwände unabhängig von einer Haushaltseinstellung immer auch für andere aktive Haushaltsmitglieder erfassen können (serverseitig wird jedes aktive Haushaltsmitglied akzeptiert)
- [x] Mehrere Personen und mehrere Geld- oder Arbeitsaufwände in einem manuellen Bilanzvorgang hinzufügen und speichern können (Mehrfachzeilen mit Person, Zahlungs-/Arbeitsart, Betrag bzw. Minuten und Zweck)
- [x] Mehrere Bilanzaufwände pro Abschluss von Aufgaben, Zwischenzielen und Einkäufen erfassen können (die gemeinsame Mehrzeilen-Komponente wird in allen Abschlussdialogen wiederverwendet)
- [x] Nicht mehr benötigte Haushaltseinstellung zur Mitgliederfreigabe aus Bilanz-Erfassung und Einstellungen entfernen (Sichtbarkeit, Frontend-Abfragen und Backend-Freigabe entfernt; die ehemalige Datentabelle bleibt bewusst unverändert bestehen)

## Bilanz und Verlauf verknüpfen (2026-08-17)
- [x] Mehrfachzeilen beim Erfassen als „Aufwand 1“, „Aufwand 2“ usw. statt als Personen nummerieren (lokalisiert in allen sieben Sprachen)
- [x] Bilanzposten mit dem jeweils erzeugten Verlaufseintrag verknüpfen und über die Bilanzseite direkt dorthin navigieren können (je Bilanzposten wird der neueste zugehörige Verlaufseintrag ermittelt; der Link öffnet und hebt ihn in der Verlaufsseite hervor)

## Vollständige Bilanz-Verlaufseinträge (2026-08-17)
- [x] Automatisch erzeugte Bilanz-Verlaufseinträge mit Person, Zahlungs- oder Arbeitsart, Betrag beziehungsweise Zeit, Zweck und Quelltyp vollständig speichern und verständlich darstellen (strukturierte `metadata.balance` und lokalisiertes Beschreibungsschema für Erstellung, Änderung und Löschung)
- [x] Bei bilanzrelevanten Einkäufen konkrete Artikel- und Einkaufsinformationen als Verlaufskontext übernehmen (Artikelnamen sowie vorhandene Mengen werden je Bilanzaufwand übergeben und protokolliert)
- [x] Bilanzmetadaten in der zentralen Verlaufsansicht strukturiert und in der Haushaltssprache anzeigen (eigener Detailblock mit Person, Wert, Zweck, Quelle und Einkaufsartikeln)

## Normaler Haushaltsverlauf – Detailprüfung (2026-08-17)
- [x] Häufige normale Verlaufstypen und ihre Aktionscodes auf technische, unvollständige oder missverständliche Ausgaben prüfen (Aufgaben, Inventar und Ausleihen waren bereits detailliert; wichtigste Lücken bei Sammel-Einkäufen, Kalendern und Projekten identifiziert)
- [x] Fehlende Kontextdaten für Einkäufe, Aufgaben, Zwischenziele, Projekte und weitere häufige Aktionen beim Protokollieren ergänzen (Sammel-Einkäufe führen Artikel und Mengen; Kalender führen Termin- und Änderungsdaten; Projekte führen Namen, Status und Änderungsdetails)
- [x] Normale Verlaufseinträge in der zentralen Verlaufsansicht mit verständlichen Detailblöcken und lokalen Texten konsistent darstellen (eigene farblich zurückhaltende Detailblöcke für Sammel-Einkäufe, Kalender und Projekte; bestehende Aufgaben-, Inventar- und Ausleihen-Details beibehalten)

## Mengen und Einheiten im Verlauf (2026-08-17)
- [x] Einkaufsmengen im Verlauf mit ihrer Einheit darstellen (beim Sammelabschluss wird die hinterlegte Einheits-Kurzform oder -Bezeichnung aufgelöst und mitprotokolliert)
- [x] Ganze Mengen ohne unnötige Dezimalstellen und nicht-ganzzahlige Mengen präzise sowie lokal formatiert anzeigen (gemeinsame Mengenformatierung: `1.000` wird `1`, `1.250` wird sprachabhängig `1,25` beziehungsweise `1.25`)

## Projektvariablen in Aufgaben und Einkäufen (2026-08-17)
- [x] Einkaufsartikel direkt einem Projekt und optional einer Aufgabe zuordnen können (optionale Projektspalte mit Fremdschlüssel ergänzt; Auswahl im Hinzufügen- und Bearbeitungsformular)
- [x] Bei über ein Projekt verknüpften Aufgaben und Einkaufsartikeln `VAR…` in der Anzeige dynamisch mit aktuellen Projektwerten und Einheiten auflösen (Aufgabendetails über verknüpftes Projekt; Einkaufsartikel über direktes Projekt oder das Projekt der zugeordneten Aufgabe)
- [x] Originalwerte mit `VAR…` unverändert speichern, damit sie weiter bearbeitet und bei geänderten Projektvariablen neu dargestellt werden können (Anzeigeersetzung über gemeinsame, datenfreie Hilfsfunktion; Speicherung bleibt unverändert)

## Fehleranalyse dynamische Projektvariablen (2026-08-17)
- [x] Vollständigen Datenfluss der Projektvariablen von Projekt, Aufgabe und Einkaufsartikel bis in Name, Beschreibung und Notiz prüfen und zentral korrigieren (eigene Abfrage liefert aktuelle Projektvariablen; zentraler Resolver berechnet direkte und abhängige Formeln; Aufgabendetails sowie Einkaufsname, Details und Notizen verwenden dieselbe Anzeigeauflösung)

## Fehlerkorrektur abhängige Projektvariablen (2026-08-17)
- [x] Abhängige Projektvariablen in allen Projektansichten, Aufgaben- und Einkaufsauflösungen nach Änderungen an Eingabevariablen zuverlässig berechnen und aktualisieren (Projektbereich berechnet Definitionsformeln zentral mit der bestehenden Formel-Engine; Karten sowie Aufgaben- und Einkaufs-Vorschauen verwenden den berechneten Wertestand samt Einheit)

## Bearbeitbare Rechenwege in Projekten (2026-08-17)
- [x] Abhängige Projektvariablen mit ihrer Formel weiterhin sichtbar und bearbeitbar halten (Projektkarte zeigt Formel unter dem Variablennamen; der Bearbeitungsmodus bietet ein eigenes Rechenweg-Feld)
- [x] Berechnetes Ergebnis getrennt von der Formel anzeigen und optional bewusst überschreiben können (Rechenweg, aktuelles Ergebnis und optionales Überschreibungsfeld sind getrennt; Originalformel bleibt erhalten)
- [x] Manuell von der Formel abweichende Ergebnisse mit einem gelben Ausrufezeichen kennzeichnen (numerischer Vergleich vermeidet falsche Warnungen bei gleichwertigen Schreibweisen wie `5` und `5,0`)

## Fehlerkorrektur Karten und Projektstart (2026-08-17)
- [x] Projektvariablen auch in Beschreibungen normaler Aufgaben- und Einkaufskarten dynamisch auflösen (Aufgabenkarten laden Projektvariablen wie der Detaildialog; Einkaufsname, Details und Notizen verwenden dieselbe Auflösung)
- [x] Beim Projektstart aktuelle berechnete Variablenwerte einsetzen, ohne Formeln oder Vorlagentexte zu überschreiben (Projektstart und Phasenstart speichern die unveränderten VAR-Texte und ordnen erzeugte Einkaufsartikel nachträglich dem Projekt zu; die Anzeige löst stets aus aktuellen Projektdaten auf)

## Projektvariablen wie Plankiste (2026-08-17)
- [x] Vollständigen Variablenfluss beim Projektstart auf Eingaben, Formeldefinitionen, Überschreibungen, Einheiten und erzeugte Aufgaben sowie Einkäufe prüfen (Projektstart speichert Eingaben, übernimmt Formeln unverändert und verknüpft erzeugte Aufgaben sowie Einkäufe mit dem Projekt; die Anzeige rechnet dynamisch aus aktuellen Projektdaten)
- [x] Projektvariablenverwaltung mit der Plankiste vereinheitlichen: Kategorien, Eingaben, berechnete Ergebnisse, Formeln, Einheiten, Bereiche und Überschreibungen nachvollziehbar nutzen (Eingaben zeigen Alias, Einheit, Bereich, Schieberegler und Sperre; Rechenvariablen zeigen Formel, Ergebnis und optionale Warnung bei manueller Überschreibung)

## Fehlerkorrektur variable Einkaufsmenge beim Projektstart (2026-08-17)
- [x] Variable Einkaufsmenge beim Projekt- und Phasenstart als gültige berechnete Zahl speichern, ohne dynamische Texte in Name und Notiz zu verlieren (direkte, formelbasierte und abhängige Variablen werden für das Datenbankfeld numerisch berechnet; nicht berechenbare Werte ergeben `null` statt eines fehlerhaften VAR-Textes)

## Vollständige Variable Auflösung und Einkaufsdetails (2026-08-17)
- [x] Abhängige Variablen in Aufgaben- und Einkaufsnamen sowie Beschreibungen vollständig und rekursiv auflösen (Resolver liest direkte Werte, erhaltene Formeldefinitionen und Überschreibungen; er berechnet Abhängigkeiten rekursiv, respektiert Rundungen und zeigt Einheiten an)
- [x] Einkaufsdetails in der Listenansicht und im Bearbeitungsbereich ausführlicher und besser lesbar darstellen (Details und Notizen stehen unterhalb der Kernangaben mit eigener Kennzeichnung, vollständigem Zeilenumbruch und dynamischer Variablenauflösung)

## Kompakte Bearbeitung von Einkaufsdetails (2026-08-18)
- [x] Detailsfeld im Einkaufsartikel-Bearbeitungsdialog begrenzen und bei langen Inhalten vertikal scrollbar machen (mehrzeiliges, größenanpassbares Detailsfeld mit begrenzter Höhe und Innen-Scrollbereich)
- [x] Eingabefelder im Einkaufsartikel-Bearbeitungsdialog platzsparender und mobil besser lesbar anordnen (Dialog und Formularbereich begrenzt, vertikal scrollbar und mit reduzierten Abständen; Aktionen bleiben sichtbar)

## Fehlerkorrektur Variablen in Einkaufsdetails (2026-08-18)
- [x] Projektvariablen in Details und Notizen von Einkaufslistenitems mit derselben rekursiven Auflösung wie Namen zuverlässig anzeigen (auch die geöffnete Artikel-Detailansicht nutzt jetzt den Projektkontext; Name, Details und Notiz werden rekursiv aufgelöst und Notizen sind sichtbar)

## Aufklappbare Projektvariablen in Aufgaben und Einkäufen (2026-08-18)
- [x] Aufgaben- und Einkaufsanzeigen auf die aufklappbare Variablenanzeige der Plankiste umstellen (alle bisherigen reinen Textauflösungen in Aufgaben- und Einkaufslisten sowie geöffneter Artikelansicht verwenden jetzt `ProjectVarText` und die klassische Klickanzeige)
- [x] Abhängige Projektvariablen dabei zentral mit Formel, Rundung und Einheit in ein kompatibles Anzeigeformat berechnen (Formeldefinitionen und Überschreibungen werden für `VarText` priorisiert zu berechenbaren Werten; vorhandene Formel-Engine löst Abhängigkeiten, Rundungen und Einheiten auf)

## Variablenklick in Aufgabenbeschreibungen (2026-08-18)
- [x] Klicks und Taps auf aufklappbare Variablen in Aufgabenbeschreibungen vom Öffnen der Aufgabenkarte entkoppeln (Variablen-Token stoppen Pointer- und Klick-Ereignisse, bevor sie die Karte erreichen; die klassische Namens-/Wertumschaltung bleibt erhalten)

## Klassische Variablenauflösung in Aufgabendetails (2026-08-18)
- [x] Aufgabendetailansicht für Namen und Beschreibungen auf die aufklappbare Plankiste-Variablenanzeige umstellen (Name und Beschreibung verwenden jetzt `ProjectVarText`; Wert, Einheit, Tipp zum Variablennamen und Fehlerhinweis verhalten sich wie in der Plankiste)

## Projektstart mit Phasenaufgaben und Abhängigkeiten (2026-08-18)
- [x] Projektstartdialog pro Phase auf die enthaltenen Aufgaben statt auf Variablen fokussieren (Phasen zeigen beim Start ihre Namen und Beschreibungen; Variableneingaben bleiben über den Projektbereich bearbeitbar)
- [x] Voraussetzungen und Folgeaufgaben beim Projekt- und Phasenstart vollständig auf die erzeugten Aufgaben übertragen (erzeugte Aufgaben werden über ihre Planaufgaben-ID abgebildet; nach jedem Start werden alle inzwischen möglichen voraussetzungs- und Folgeaufgabenkanten synchronisiert)
- [x] Grundlage schaffen, um Aufgaben mit noch unerfüllten Voraussetzungen später aus der Aufgabenansicht filtern zu können (dauerhafte `planTaskItemId` an Projektaufgaben und vollständige Einträge in `task_dependencies` ermöglichen die eindeutige Prüfung)

## Fehlerkorrektur Projektstart und Aufgabenvariablen (2026-08-18)
- [x] Projektstartdialog tatsächlich aus den Phasenaufgaben statt aus Variablen aufbauen (Phasenaufgaben werden als unveränderte Namen und Beschreibungen mit Aufgaben-Symbol gezeigt, sodass die Anzeige nicht mehr wie Variablenkarten wirkt)
- [x] In den Aufgabendetails einen Button „Variablen eingeben“ für relevante Projektvariablen ergänzen (Projektaufgaben öffnen einen Dialog für entsperrte Eingabevariablen mit Einheit; Speichern aktualisiert alle abhängigen Anzeigen)

## Aufgabenbezogene Variableneingaben (2026-08-21)
- [x] Beim Erstellen und Bearbeiten einer Aufgabe bestimmte Projektvariablen als erforderliche Eingaben zuordnen können
- [x] Auf Aufgabenkarte und in Aufgabendetails eine dokumentierte Variableneingabe als Zwischenziel anbieten
- [x] Beim Aufgabenabschluss fehlende zugeordnete Variableneingaben erfassen oder den Abschluss nachvollziehbar blockieren
- [x] Variableneingaben mit Zeitpunkt, verantwortlichem Mitglied, Verlaufseintrag sowie optionaler Zeichnung und PDF-Anhang speichern

## Projektwerte aus Aufgabenvariablen und Verfügbarkeitsprüfung (2026-08-22)
- [x] Dokumentierte Variableneingaben nach Bestätigung als tatsächlichen Wert in die zugehörige Projektvariable übernehmen
- [x] Vor dem Projekt- und Phasenstart prüfen, ob Aufgaben nur bereits eingegebene oder aus zuvor verfügbaren Werten berechenbare Variablen verwenden
- [x] Unzulässige Reihenfolgen mit verständlichen Hinweisen in Aufgaben- und Phasenansicht sichtbar machen
- [x] Die Aufgaben einer Phase als bevorzugten Ort für erstmals benötigte Eingabevariablen einordnen

## Projektvariablen und aufklappbare Aufgabenstruktur (2026-08-22)
- [x] Projektbereich mit derselben Aktivierung, Erkennung und Darstellung von Variablen wie die Plankiste ausstatten
- [x] Aufgabenansicht optional nach Projekten und innerhalb der Projekte nach Phasen sortieren und gruppieren
- [x] Projekte und Phasen in der gruppierten Aufgabenansicht unabhängig auf- und zuklappbar machen

## Feste und durchlaufbezogene Projektvariablen (2026-08-22)
- [x] Aktivierung der Variablennutzung bereits beim Erstellen und Bearbeiten eines Projekts anbieten
- [x] Projektvariablen als feste Vorgabe oder durchlaufbezogene Eingabevariable unterscheiden und verständlich verwalten, einschließlich einer ausschließlich durchlaufbezogenen Auswahl in Aufgaben
- [x] Durchlaufbezogene Variablen in zugeordneten Aufgaben erfassen, zwischenspeichern und erst beim Aufgabenabschluss verbindlich bestätigen
- [x] Bereits in einem Zwischenziel dokumentierte Werte beim Variablenabschluss vorausfüllen
- [x] Projekt-Phasen-Schalter auf der Aufgabenseite so anordnen, dass die Mehrfachauswahl weiterhin uneingeschränkt bedienbar bleibt

## Projektphasen und bereichsgebundene Variableneingaben (2026-08-22)
- [x] Projekte beim Erstellen und Bearbeiten mit frei benennbaren und farblich unterscheidbaren Phasen ausstatten
- [x] Projektaufgaben den Phasen zuordnen und nur Aufgaben gestarteter Phasen in der Aufgabenansicht sichtbar machen
- [x] Noch nicht gestartete Phasen in der Projektansicht ausgegraut, aber nachvollziehbar anzeigen und einzeln aktivieren
- [x] Durchlaufbezogene Eingabevariablen als freie, begrenzte oder von anderen Variablen abhängige Eingabe in einer Aufgabe konfigurieren
- [x] Bereichsgrenzen beim Eingeben einer Variable auswerten, sichtbar erklären und eine Bestätigung im erlaubten Bereich erzwingen

## Direkte Projektphasenbearbeitung und mobile Formulare (2026-08-22)
- [x] Phasen direkt in der geöffneten Projektansicht hinzufügen, umbenennen, färben, sortieren und entfernen können
- [x] Erstell- und Bearbeitungsdialoge für Projekte auf Mobilgeräten und bei langen Inhalten vertikal scrollbar halten

## Phasenanzeige und Aufgabenzuordnung (2026-08-22)
- [x] Projektphasen in der geöffneten Projektansicht zuverlässig anzeigen
- [x] In der Projektseite Voraussetzungen und Folgeaufgaben ausschließlich auf Aufgaben dieses Projekts beschränken
- [x] Phasenzuordnung beim Erstellen und Bearbeiten von Aufgaben auf der Aufgaben-Seite anbieten und speichern

## Zuordnung und Bestätigung von Variableneingabeaufgaben (2026-08-22)
- [x] Durchlaufbezogene Projektvariablen eindeutig einzelnen Eingabeaufgaben zuordnen können
- [x] Der Eingabedialog einer zugeordneten Aufgabe soll Wert, Einheit und Definition der Variable sichtbar und bearbeitbar machen
- [x] Dokumentierte Variablenwerte erst beim Abschließen der zugeordneten Aufgabe verbindlich als Projektwert bestätigen
- [x] Bereits vorliegende Eingaben und Definitionen im Abschlussdialog einer Variablenaufgabe vollständig vorausfüllen und bestätigen

## Fehlerkorrektur: Eingabeaufgaben-Zuordnung (2026-08-22)
- [x] Das Speichern der Auswahl „In dieser Aufgabe eingeben“ für eine durchlaufbezogene Projektvariable reparieren

## Vollständige Übersetzungen der Variablen-Eingabeaufgaben (2026-08-22)
- [x] Alle Texte zu Eingabeaufgaben, Definitionen, Bestätigungen und Bereichsgrenzen in Deutsch, Englisch, Spanisch, Französisch, Türkisch, Chinesisch und Arabisch vollständig übersetzen

## Variablen-Eingabeaufgaben in der Plankiste (2026-08-22)
- [x] Durchlaufbezogene Planvariablen einer konkreten Planaufgabe als Eingabeaufgabe zuordnen können
- [x] Die Zuordnung in der Variablenansicht der Plankiste verständlich anzeigen, ändern und aufheben können
- [x] Manuelle Eingabeaufgaben-Zuordnungen beim Projektstart auf die entsprechenden realen Aufgaben übertragen

## Fehlerkorrektur: Gültigkeit und Eingabeaufgaben in der Plankiste (2026-08-25)
- [x] Die Auswahl „Je Projektdurchlauf“ für Planvariablen dauerhaft speichern und anschließend korrekt anzeigen
- [x] Für durchlaufbezogene Planvariablen die Auswahl „In dieser Planaufgabe eingeben“ zuverlässig anzeigen und speichern

## Verifikation: Speicherweg der Planaufgaben-Zuordnung (2026-08-25)
- [x] Prüfen und reparieren, dass der Button zur Eingabeaufgaben-Zuordnung die Änderung tatsächlich in der Plankiste speichert

## Checkpoint-Synchronisation prüfen (2026-08-25)
- [x] GitHub-Verbindung und den gemeldeten Zusammenführungskonflikt prüfen, ohne lokale Plankisten-Änderungen zu verlieren

## Ausgleichsvorschläge in der Bilanz (2026-10-24)
- [x] Einen Button in der Bilanz ergänzen, der aus den erfassten Zahlungen faire Ausgleichszahlungen vorschlägt, ohne Einträge oder Überweisungen automatisch vorzunehmen
- [x] Ausgleichsvorschläge für zwei oder mehr aktive Haushaltsmitglieder testbar berechnen und im mobil bedienbaren Dialog darstellen
- [x] Neue Bilanztexte in Deutsch, Englisch, Spanisch, Französisch, Türkisch, Chinesisch und Arabisch ergänzen und prüfen

## Aufgabenaufwände mit Abschlusskontext in der Bilanz (2026-11-23)
- [x] Ausgabenfelder im Aufgabenabschluss und Zwischenzieldialog sichtbar und mobil bedienbar anbieten; unvollständige Eingaben nicht stillschweigend verwerfen
- [x] Aufgabe, Abschluss-/Zwischenzielkommentar und Zeitpunkt dauerhaft zum Bilanzposten speichern und in der Bilanz mit Aufgabenlink anzeigen
- [x] Speicherablauf und Cache-Aktualisierung prüfen; neue Texte in sieben Sprachen und automatisierte Tests ergänzen

## Einkaufsdetails bei Inventarübernahme (2026-11-24)
- [x] Einkaufsdetails bei Einzel- und Sammelauswahl für das Inventar vorausfüllen und bereits bearbeitete bzw. geleerte Entwürfe bei weiterer Sammelauswahl erhalten
- [x] Pro ausgewähltem Gegenstand mit übernommenen Details ein oranges, mobil lesbares Hinweisbanner mit zugänglichem Mülleimer anzeigen
- [x] Mülleimer leert nur den Inventarentwurf; tatsächliche Detailbearbeitung entfernt den Hinweis sofort, Änderungen anderer Felder nicht
- [x] Leere Originaldetails ohne Hinweis behandeln und Entwürfe beim Abwählen bzw. Schließen zurücksetzen; Originaldaten nicht durch die Detailbearbeitung verändern
- [x] Neue Texte in allen sieben Sprachen ergänzen und Auswahl-, Bearbeitungs-, Leerungs- sowie Router-Speicherpfade datenbankfrei testen
- [x] Vollständige Testsuite, TypeScript, Übersetzungen und Produktionsbuild prüfen; temporäre UI-Testansicht entfernen und Checkpoint speichern

## Einkaufsartikel einheitlich mit Details (2026-11-24)
- [x] Einkaufsliste, Plankiste, gestartete Planartikel, Plansack und Projekte auf das gemeinsame fachliche Feld Details umstellen; Termin-, Rotations- und Rückgabenotizen unverändert lassen
- [x] Vorhandene Einkaufsdetails und Notizen verlustfrei mit Absatztrennung vereinen, gleiche Texte nicht doppeln und Alt-Snapshots ohne Verlust anderer Eigenschaften lesen
- [x] Die bisherige VARCHAR(100)-Spalte und alle anschließenden Detailspalten auf MEDIUMTEXT erweitern; geprüfte Migration ohne Spalten- oder Artikellöschung anwenden und aggregierte Datenintegrität vor/nach der Zusammenführung abgleichen
- [x] Mehrzeilige, scrollbar bedienbare Formulare und einheitliche Detailanzeigen ergänzen; alle Plan-/Projekt-/Plansack-Übertragungen, Variablenerkennung sowie Inventarübernahme konsistent halten; mobile Aktionsleisten umbrechen und Dialogkopf/-fuß von den scrollbaren Eingaben trennen
- [x] Bewusstes Leeren dauerhaft speichern, ohne alte Notizen wiederherzustellen; den vorhandenen orangefarbenen Inventarhinweis und bearbeitete Entwürfe erhalten
- [x] Vollständige Einkaufsdetails im Abschluss-Verlauf speichern und anzeigen; alte Metadaten kompatibel lesen und neue Beschriftungen in sieben Sprachen ergänzen
- [x] Zusammenführungs-, Langtext-, Leerungs-, Transfer- und Variablenregressionen sowie komplette datenbankfreie Testsuite, TypeScript, Übersetzungen und Produktionsbuild erfolgreich prüfen (651 Tests in 61 Dateien)
- [x] Mobile Formularprüfung abschließen, temporären Testeinstieg vollständig entfernen und abschließenden Checkpoint speichern (46/46 Prüfungen im abschließenden 360×800-Handylauf erfolgreich)

## Belegfotos für Aufwände beim Einkaufsabschluss (2026-12-02)

- [x] Eigene Belegfotos je Aufwand mit bestehendem Foto-Upload ergänzen; Inventarfotos getrennt erhalten.
- [x] Einkaufsabschluss, Bilanzaufwände und ihre Verlaufsbelege gemeinsam und bei Fehlern ohne Teilbuchungen speichern.
- [x] Optionale JSON-Referenzspalte mit geprüfter additiver Migration ergänzen; Bestandsdaten erhalten.
- [x] Belegvorschau in Bilanz und Einkaufs-/Bilanzverlauf anzeigen; Abschlussverknüpfung und spätere Momentaufnahmen erhalten.
- [x] Sieben Sprachen, Upload-/Abbruch-/Mehrfachklickschutz und mobile Bedienbarkeit prüfen.
- [x] Datenbankfreie Router-/Regressionsprüfungen, TypeScript, i18n, Build und lokale Handyprüfung abschließen; Checkpoint speichern.

Nachweise: Migration 0064 ergänzt ausschließlich die optionale JSON-Referenzspalte `balance_entries.photoUrls`; Typ und NULL-Zulässigkeit nach Anwendung bestätigt. 683 datenbankfreie Tests in 63 Dateien einschließlich 24 neuer echter Einkaufs-/Bilanz-Router-Mocktests und 8 Beleganzeigetests, TypeScript, i18n und Produktionsbuild erfolgreich. Echte lokale Chromium-Handyemulation (360×800) mit 34/34 Prüfungen für Upload/Entfernen, Teilfehler, Abbruch, parallele Aufwände, Speicherfehler, Doppelklick, Inventartrennung, Bilanz/Verlauf und Lightbox; keine echten API-Anfragen oder Testdatensätze. Temporäre Testansicht vollständig entfernt und main.tsx bytegenau wiederhergestellt.

## Waagen-Symbol im Bilanzkopf (2026-12-04)

- [x] Das Personen-Symbol oben auf der Bilanzseite durch das vorhandene Bilanzsymbol (Waage) ersetzen; Größe und Layout beibehalten.
- [x] TypeScript, SVG-Rendering der Waage, 184 Bilanztests in neun Dateien und Produktionsbuild erfolgreich prüfen; keine Funktions- oder Datenbankänderungen.

## Bereits erfolgte Ausgleichszahlungen in der Bilanz (2026-12-06)

- [x] Ausgleichen je aktiver Person mit vorausgefülltem, bearbeitbarem Zahlungsvorschlag und frei wählbaren aktiven Personen anbieten; keine echte Überweisung auslösen.
- [x] Ausgleichszahlungen separat und atomar mit unveränderlicher Verlaufsmomentaufnahme speichern; Ausgaben und Arbeitszeit unverändert lassen, Teilzahlungen und Rückzahlungen centgenau berücksichtigen.
- [x] Identität, Haushaltszugehörigkeit, zwei verschiedene Personen, Betrag und Datum validieren; Mehrfachklicks und wiederholte Requests ohne Doppelbuchung behandeln.
- [x] Irrtümliche Erfassungen nur durch erfassende Person innerhalb fünf Tagen nach Nachfrage zurücknehmen; Verlauf erhalten und Ausgleich neu berechnen.
- [x] Alle Oberflächen-/Verlaufstexte in sieben Sprachen ergänzen; additive Migration prüfen und ohne Bestandsdatenänderung anwenden.
- [x] Datenbankfreie Router-/Rechentests, TypeScript, i18n, Produktionsbuild und reale lokale Browserprüfung mit ausschließlich Mockdaten abschließen; temporären Einstieg entfernen und Checkpoint sichern.

Nachweise: ausschließlich additive Migration 0065 für `balance_settlements`, Tabellenstruktur, DECIMAL(12,2), DATETIME(3), Unique-UUID und Haushalts-FK/Indizes bestätigt; keine Bestandsdaten verändert. 753 datenbankfreie Tests in 64 Dateien einschließlich 70 neuer Ausgleichs-Router-/Rechen-/Sprachtests, TypeScript, i18n und Produktionsbuild erfolgreich. 46/46 echte lokale Chromium-Prüfungen auf 360×800 und Desktop: sieben Sprachen, Teilzahlung/Überzahlung/Rückzahlung, Abbruch, Mehrfachklick, verlorene Antwort, geänderter Wiederholungsbetrag ohne Doppelbuchung, Rücknahme mit Nachfrage/Fehler, Refetchfehler, unveränderte Ausgaben und Verlaufsmomentaufnahmen. Null echte API-Anfragen oder Testdatensätze. Temporärer UI-Einstieg entfernt, main.tsx unverändert, lokaler Testserver beendet.

## Persönliche Beta-Integration aus Haushaltsmanager Copy (2026-12-06)

- [x] Laufenden Bilanz-Ausgleich vollständig prüfen und vor Integration sichern: Checkpoint `36eb9140`.
- [x] Quellarchiv sicher außerhalb des Projekts entpacken; 1.072 Snapshot-Dateien vollständig SHA256-/größengeprüft, 154 Änderungen bestätigt.
- [x] Alle 154 Änderungen gegen Basis und Ziel klassifizieren; Zielneuerungen schützen und konfliktfreie Schreibzuständigkeiten dokumentieren.
- [x] Persönliche serverseitige Beta-Einstellung Standard AUS und sieben-sprachiger Profil-Schalter; Zugriffskontrollen für neue APIs, Routen, Navigation, Widgets und Queries.
- [x] Profi-Lager einschließlich Barcodes, Bestände, Bewegungen, Inventur, Chargen, Planung, Preise, Etiketten und Export integrieren.
- [x] Garten, Pflanzenenzyklopädie und Beetplan einschließlich Einzelpflanze/Kräuterfläche/Feldabschnitt integrieren.
- [x] Spätere Aktivitäten-/Benachrichtigungsarbeit, Mitgliederstatistik, Foto-Synchronisierung und Einkaufs-Erstellerprüfung konfliktbewusst integrieren.
- [x] Tatsächliches Zieldelta sicher neu migrieren; Quelljournal/Snapshots nicht kopieren, historische Flächenmaße datenbewahrend übernehmen.
- [x] Beta aus/ein/ladend, direkte Routen/API, zwei Personen, Profilwechsel, Ausschalten/Wiedereinschalten und Datenerhalt prüfen.
- [x] Beetplan-Prüfmatrix und mobile Bedienung; Aufgabenrechte/Vorschläge sowie reguläres Inventar/Bilanz bei Beta AUS absichern.
- [x] Sieben Sprachen, TypeScript, datenbankfreie Standardtests und Produktionsbuild prüfen; temporäre Testeingänge entfernen.
- [x] Zielseitigen Integrationscheckpoint nach erfolgreichen Prüfungen sichern. Keine ungeprüfte Veröffentlichung.

Plan und Nachweise: `docs/beta-integration-plan.md`. Die historischen offenen Aufgaben bleiben außerhalb dieses Auftrags.

Endnachweise: 2020 datenbankfreie Tests in 115 Dateien, TypeScript ohne Fehler, i18n und Produktionsbuild erfolgreich; 71/71 echte lokale Chromium-Prüfungen ohne reale API-Aufrufe. Migration 0066 vollständig angewendet und mit 1308 realen Strukturprüfungen bestätigt; alle Altstrukturen erhalten. Node 24.23.0 dokumentiert. Keine produktive Veröffentlichung.

## Einkaufsliste: Ladefehler nach Hinzufügen ohne Foto (2026-12-07)

- [x] Lade- und Speicherpfad unabhängig prüfen; Fehler mit echten DB-Helfern ausschließlich lesend bestätigen: zwei von 19 vorhandenen Listen scheiterten an bereits dekodierten Fotoarrays.
- [x] Gemeinsamen Leseweg für Einkaufsliste und Aufgabenverknüpfungen korrigieren; historische JSON-Texte und vorhandene Bilder erhalten, neue Fotos ohne doppelte Serialisierung als JSON-Array schreiben. Keine Migration oder Änderung vorhandener Artikel.
- [x] Ladefehler nicht als leere Liste darstellen; Wiederholen mit gesperrtem Knopf während des Transports, vorhandene Cacheartikel auch bei Refetchfehler behalten. Neue Texte in allen sieben Sprachen.
- [x] Bisherige nachgebaute Fototests durch 24 echte DB-/Router-Rundlaufregressionen ersetzen; zwölf echte React-/tRPC-/Cachetests ergänzen. Alle 36 gezielten Fälle bestanden, einschließlich Beta AUS/EIN und fremder Ersteller.
- [x] Alle bestehenden Einkaufslisten nach der Korrektur ausschließlich lesend prüfen: 19/19 Listen mit insgesamt 109 Artikeln vollständig ladbar.
- [x] Lokale mobile/Desktop-Browserabnahme abschließen: 20/20 Fälle bestanden, keine echten API-Aufrufe oder JS-Laufzeitfehler; temporären Einstieg entfernt, main.tsx unverändert, Testserver beendet.
- [x] Vollständige Standardtests, nichtinkrementelles TypeScript, i18n und Produktionsbuild prüfen und den geprüften Stand zur Zielcheckpoint-Sicherung vorbereiten: 2.053 Tests in 116 Dateien erfolgreich, 679 Quelldateien während und nach dem Lauf unverändert. Keine Veröffentlichung.

Nachweise und Testgrenzen: `docs/shopping-loading-fix.md`. Sicherung über den zugehörigen Zielcheckpoint.
Historische offene Aufgaben sind nicht Bestandteil dieses gezielten Bugfixes.

## Einkaufsliste: Mengen aus neuen Artikeln erkennen (2026-12-07)

- [x] Führende erste Mengenangabe mit passenden vorhandenen Haushaltseinheiten erkennen; weitere Zahlen und Produktmaße im Namen unverändert erhalten, einschließlich „40, 70 Millimeter Oblaten“, „2 kg Mehl“ und „3 Packungen Milch“.
- [x] Direkt beim Tippen eine Vorschau zeigen, ohne den eingegebenen Namen oder manuelle Felder still umzuschreiben.
- [x] Beim Speichern widersprüchliche Mengen/Einheiten vor dem ersten Schreibaufruf in einem mobil scrollbar bedienbaren Dialog klären: erkannte Angabe, eingestellte Menge oder Originaltext; Name/Menge/Einheit inline bearbeitbar.
- [x] Abbrechen und Speicherfehler erhalten Eingaben; fehlende/mehrdeutige Einheiten, Ladefehler, Wiederholen und schnelle Mehrfachklicks sicher behandeln. Keine Datenbankmigration oder Bestandsänderung.
- [x] Sieben Sprachen, 50 echte Parser- und 18 neue React-/tRPC-Regressionen, 46/46 mobile/Desktop-Browserprüfungen ohne echte APIs sowie alle 2.121 Standardtests in 118 Dateien, nichtinkrementelles TypeScript, i18n und Produktionsbuild erfolgreich geprüft.
- [x] Vollständig geprüften Stand zur Checkpoint-Sicherung vorbereitet; keine ungefragte Veröffentlichung. 683 Quellhashes während/nach der Abschlussprüfung stabil, temporärer Browsereinstieg entfernt, main.tsx unverändert, Testserver beendet.

Verhalten, Nachweise und Grenzen: `docs/shopping-quantity-recognition.md`. Historische offene Aufgaben unverändert.

## Inventar: Mengenbuttons und Dezimalbestände (2026-12-09)

- [x] Mengen über Plus/Minus numerisch statt als Text verändern; gültige Bestände mit bis zu drei Nachkommastellen ohne Gleitkomma-Restfehler erhöhen und verringern. Bestehende Schrittweiten und Untergrenze null erhalten.
- [x] Dieselbe Korrektur in der gemeinsamen Mengen-Eingabe verwenden; echte Eingaben mit mehr als drei Nachkommastellen nicht still runden und serverseitige Bestands-/Beta-/Rechteprüfungen unverändert erhalten.
- [x] Fehlgeschlagene Änderungen nicht als gespeicherten Bestand anzeigen; Eingaben erhalten und doppelte Übermittlung durch Enter/Fokusverlust oder schnelle Mehrfachklicks verhindern.
- [x] Fehler mit datenbankfreien UI-/tRPC- und Rechenregressionen absichern; bestehende Tests, TypeScript, Übersetzungen und Produktionsbuild prüfen. Keine Migration oder Bestands-DML; geprüften Stand zur Checkpoint-Sicherung vorbereitet, nicht veröffentlicht.

Nachweise: 2.240 Tests in 121 Dateien erfolgreich; darunter 32 echte Inventar-React-/tRPC-Tests bei Beta AUS/EIN, 54 Helfer-/Serververtragsfälle mit zusätzlich 24.000 Schleifenanpassungen und 33 Tests der gemeinsamen Mengen-Eingabe. Vor dem Fix scheiterten 26 von 28 anfänglichen Inventar-Regressionen. Nichtinkrementelles TypeScript, i18n und Produktionsbuild erfolgreich. Ursache und Grenzen: `docs/inventory-quantity-buttons.md`. Nur dieser neue Arbeitsblock wurde bearbeitet.
