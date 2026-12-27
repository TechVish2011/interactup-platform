# Light and dark accessibility audit

Run `node tests/accessibility.cjs` from the project directory. The suite starts a local app with an in-memory database and uses Microsoft Edge by default. It checks 88 combinations of route, viewport and theme, including signed-out, member and admin pages and the captioned video page. Set `A11Y_VERBOSE=1` to list contrast areas that axe cannot evaluate automatically, such as gradients or background images.

The keyboard flow verifies skip-to-content focus, opening mobile navigation and its submenus, restoring focus with Escape, switching theme and retaining the selected theme after reload. The suite also measures the member sidebar name against both gradient endpoints in each theme and checks for document-level overflow at desktop and 320 CSS pixels on selected core routes.

The changes fix contrast pairs, visible focus indicators, accessible link names, inline link affordance, moving decorative content, and repeated timer announcements. This is a core-flow pass with automated WCAG A/AA checks and browser interaction tests. It is not a certification of WCAG conformance or a substitute for testing with screen readers and real devices.
