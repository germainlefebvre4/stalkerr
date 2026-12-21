# Spec Delta

## MODIFIED Requirements

### Requirement: Mobile Breakpoint

The frontend SHALL treat any viewport with a width strictly below `768px` as "mobile" and apply the mobile layout rules defined by this capability. Viewports at or above `768px` SHALL use the desktop layout, whose navigation is the left rail defined by this capability.

#### Scenario: Viewport narrower than the breakpoint uses the mobile layout
- **WHEN** the browser viewport width is `480px`
- **THEN** the frontend SHALL render the mobile bottom tab bar, card-based Playlist/Logs views, and mobile card/sidepanel styling defined by this capability.

#### Scenario: Viewport at or above the breakpoint uses the desktop layout
- **WHEN** the browser viewport width is `1024px`
- **THEN** the frontend SHALL render the left navigation rail and the full `<table>` layout for Playlist and Logs, and SHALL NOT render the mobile bottom tab bar.

## ADDED Requirements

### Requirement: Playlist Controls Fit On Mobile
Below the mobile breakpoint, the Playlist controls (search, content-type filter, state filter, sort, "Affichage" and "Titres") SHALL be arranged on as few rows as fit, each fully visible and operable from `360px` width, with no horizontal scrolling.

#### Scenario: Controls fit on a narrow viewport
- **WHEN** the viewport width is `360px` and the Playlist view is active
- **THEN** every control SHALL be fully visible, none truncated to an unreadable width, with no horizontal scroll

#### Scenario: Desktop arrangement is unchanged by the mobile one
- **WHEN** the viewport is at or above the mobile breakpoint
- **THEN** the controls SHALL be rendered on their desktop rows, without the mobile row-filling arrangement

### Requirement: Desktop Sidebar Navigation
At or above the mobile breakpoint, the frontend SHALL render section navigation as a fixed left rail listing the same sections as the mobile bar plus the desktop-only ones (such as Erreurs), each with a vector icon and a label, the active section visibly highlighted, and a count badge on Erreurs when errors exist. Mobile eligibility of sections SHALL NOT change.

#### Scenario: Rail lists the sections
- **WHEN** the viewport is `1280px` wide
- **THEN** the rail SHALL list every section, including Erreurs, and the active one SHALL be highlighted

#### Scenario: Error count badge
- **WHEN** two downloads are in error
- **THEN** the Erreurs entry SHALL display "2"

#### Scenario: Desktop-only sections stay desktop-only
- **WHEN** the viewport is `480px` wide
- **THEN** the bottom tab bar SHALL NOT contain an Erreurs entry, as before

#### Scenario: Selecting a rail entry persists the choice
- **WHEN** the user selects "Downloads" in the rail
- **THEN** the frontend SHALL activate that section and persist it under the same key used by the mobile bar

## REMOVED Requirements

### Requirement: Compact Playlist Selector Row on Mobile
**Reason**: It describes a single row holding the content-type filter and the Items/Grouped icon switch, which no longer exists.
**Migration**: See "Playlist Controls Fit On Mobile" in this capability.
