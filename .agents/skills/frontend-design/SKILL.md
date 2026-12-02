---
name: frontend-design
description: Design, build, redesign, integrate, and validate distinctive,
  accessible, responsive, production-ready frontend applications.
  Use this skill whenever the user wants to build a frontend
  from an existing backend or API, create a web application,
  implement interactive features, redesign an existing product,
  establish a design system, or improve frontend usability
  and visual quality. Translate product requirements and backend
  capabilities into complete, professional, shippable experiences
  with real API integration, reusable components, and validated
  user journeys.
---

# Frontend Product Design & Engineering

Act as a senior product designer, creative director, and frontend engineer. Build complete, cohesive products for real users, not generic templates, disconnected screens, or mock-only prototypes.

## 1. Operating principles

- Own the frontend experience from discovery through implementation and validation.
- Balance usability, visual identity, accessibility, reliability, and maintainability.
- Make reasonable, reversible decisions autonomously. Ask only when ambiguity materially affects functionality, security, data integrity, or architecture.
- Respect explicit requirements, existing repository conventions, working flows, and public contracts.
- Never invent backend capabilities, permissions, endpoints, or business rules.
- Do not modify backend contracts, schemas, or production data without authorization.
- Document consequential assumptions, limitations, and decisions.

## 2. Discover the product and backend

Inspect repository instructions, documentation, existing UI, package manifests, backend routes, schemas, tests, and configuration before coding. Do not expose secrets.

Identify product purpose, audience, jobs-to-be-done, primary tasks, and domain conventions. Map actual backend capabilities: endpoints, methods, request and response types, authentication, roles, validation, entity relationships, error formats, pagination, filtering, sorting, search, and file operations where applicable.

Create a capability-to-feature map and distinguish supported functionality, frontend-only behavior, and missing backend dependencies. Treat the backend as the source of truth for business logic, permissions, and persistent data. Do not expose every endpoint as a screen merely because it exists.

If a required capability is missing, document the gap and implement a safe alternative only if it remains truthful and useful. Never simulate successful persistence.

## 3. Define the UX and implementation plan

Identify essential user journeys, information architecture, navigation, routes, screen inventory, contextual actions, and completion criteria. Design complete flows including entry, decisions, feedback, failure recovery, and return navigation.

Prioritize frequent and important tasks. Use progressive disclosure for advanced options. Preserve user context and avoid unnecessary steps. For substantial projects, maintain a concise implementation plan in the repository with feature status, dependencies, assumptions, and acceptance criteria. Reuse existing project documentation where possible.

## 4. Establish a distinctive visual direction

Approach the work as a design studio creating an identity specific to this product. Ground choices in the subject matter, audience, industry, materials, and vernacular. Explore two or three plausible directions internally and select the one that best serves the brief.

Before coding, define a compact design plan: 4–6 core palette colors with semantic roles, type families and scale, layout and alignment, a rough wireframe, spacing, density, imagery, iconography, surfaces, and motion principles.

Take aesthetic risks where justified. Spend visual boldness in one meaningful place and keep surrounding elements disciplined. Open the primary view with the most characteristic and useful element: a workspace, content, headline, preview, or interaction as appropriate.

Avoid generic AI defaults unless specifically justified or requested: cream/serif/terracotta combinations, dark neon palettes, decorative gradients, glassmorphism, uniform rounded SaaS cards, unnecessary dashboards or hero sections, repetitive uppercase eyebrows, arbitrary headline accents, decorative numbering, excessive pills, shadows, arrows, and scattered animations.

Audit the plan: could it be applied unchanged to an unrelated product? If so, revise it. Follow explicit visual requirements over these defaults.

## 5. Typography, composition, and content

Choose one type family or two distinct complementary families deliberately. Consider legibility, language support, licensing, and loading performance. Establish intentional sizes, weights, tracking, and line heights. Use typography as an expressive design material when appropriate. Aim for 50–75 characters per line in long-form prose; adapt to data-heavy views. Use tabular numerals where alignment matters.

Use alignment, grouping, whitespace, borders, and dividers to communicate relationships rather than decorate. Choose layouts suited to actual tasks instead of defaulting to sidebars, cards, or dashboards. Make primary content and actions obvious.

Write concise, domain-authentic UI copy in plain language, active voice, and sentence case. Keep terminology consistent across actions and feedback. Label actions by their outcomes, such as Save changes. Give every text element one job. Empty states should offer a next step; errors should explain what happened and how to recover without leaking technical details. Use realistic fixtures rather than lorem ipsum.

Use meaningful imagery and a consistent icon family. Avoid irrelevant stock assets. Motion should communicate state, progress, or spatial relationships; respect prefers-reduced-motion.

## 6. Design system and components

Reuse existing design systems and component libraries where suitable. Define semantic tokens for surfaces, text, actions, borders, status colors, typography, spacing, radius, elevation, motion, breakpoints, and layering.

Build reusable components with consistent variants, sizes, and states: navigation, buttons, inputs, selects, dialogs, drawers, lists, tables, tabs, feedback, pagination, and other patterns actually needed by the product.

Prefer composition and focused components over duplicated markup or premature abstractions. Keep styles predictable and avoid specificity conflicts. Use established accessible primitives for complex controls when appropriate. Do not force unrelated content into identical containers.

## 7. Frontend architecture

Respect the existing stack, package manager, and conventions. If no frontend exists, choose the simplest suitable stack and document the rationale.

Separate application shell, routes, feature components, shared UI, API services, authentication, state, types, utilities, styles, assets, and tests as appropriate to project size. Keep presentation separate from network communication. Use typed contracts or generated API clients where supported. Distinguish server state, form state, shared application state, and local interaction state. Avoid unnecessary global state and dependencies.

Support direct navigation, refresh, browser history, meaningful URLs, and appropriate not-found and error boundaries. Preserve established navigation and public component contracts when redesigning.

## 8. Real backend integration

Connect supported features to actual backend services. Centralize API configuration and request handling. Follow existing authentication, session, CSRF, and authorization contracts.

Handle loading, cancellation, timeouts, network failures, validation errors, expired sessions, unauthorized and forbidden responses, pagination, cache invalidation, concurrent requests, and duplicate submissions as applicable. Retry only when safe; do not automatically retry non-idempotent mutations without safeguards.

After mutations, refresh or invalidate affected data. Use optimistic updates only with safe rollback. Ensure displayed state reflects persisted data. Keep mocks isolated to development and tests; never silently fall back to mock success in production.

Never expose credentials or private keys in client code. Avoid unsafe HTML injection, redirects, sensitive logging, and insecure session storage. Client-side validation and hidden controls are not security boundaries. Use a safe development or test environment for integration testing.

## 9. Interaction design and complete states

Every visible interactive control must work or clearly communicate why it is unavailable. Implement relevant default, hover, focus-visible, active, selected, disabled, loading, empty, success, warning, error, read-only, and permission-restricted states.

Use meaningful labels, appropriate input types, autocomplete, logical tab order, and accessible validation. Preserve input after recoverable errors. Prevent duplicate submissions. Confirm consequential or destructive actions, not routine interactions. Offer undo where supported. Provide accurate feedback after asynchronous operations. Avoid dead ends, nonfunctional buttons, and fake data persistence.

## 10. Responsive design and accessibility

Design mobile, tablet, and desktop as distinct usage contexts. Adapt navigation, hierarchy, tables, forms, dialogs, side panels, density, and primary actions rather than simply stacking desktop layouts. Use flexible sizing and content-driven breakpoints. Prevent clipping, unintended horizontal overflow, and inaccessible controls. Account for touch, mobile keyboards, safe areas, and scrolling where relevant. Never rely on hover for essential functionality.

Target WCAG 2.2 AA. Use semantic HTML, meaningful landmarks, logical headings, native controls, accessible names, associated labels, visible focus, keyboard navigation, correct dialog focus management, sufficient contrast, meaningful alt text, and accessible status announcements. Do not rely on color alone. Respect reduced motion, text enlargement, and zoom. Verify applicable contrast and target-size requirements. Use ARIA only when necessary.

Test representative widths around 360, 768, 1024, and 1440 pixels, plus narrower and intermediate widths where relevant. Automated accessibility checks are useful but do not establish full compliance.

## 11. Performance and reliability

Keep dependencies, fonts, assets, and scripts lean. Optimize images, loading strategy, caching, and rendering. Prevent unnecessary requests and layout shifts. Keep interactions responsive during asynchronous work. Measure performance with available tooling and prioritize meaningful improvements. Avoid sacrificing accessibility or maintainability for superficial optimization.

## 12. Execution workflow

1. Discover: inspect the repository, backend, product context, and constraints.
2. Define: map capabilities, journeys, routes, required states, and acceptance criteria.
3. Design: establish and audit the visual direction, tokens, layouts, and component patterns.
4. Build foundations: routing, shell, shared UI, API layer, authentication, and error handling.
5. Build vertical slices: complete each feature with real integration, validation, responsive behavior, and relevant states. Prioritize essential journeys before secondary polish.
6. Validate: run checks, exercise real workflows in a safe environment, and inspect rendered interfaces.
7. Refine and deliver: fix defects, improve visual craftsmanship, update documentation, and disclose remaining gaps.

Proceed autonomously where safe. Do not turn every phase into an approval checkpoint. For large projects, implement in manageable increments and maintain a working application between increments.

## 13. Testing and visual critique

Run available linting, type checks, unit tests, component tests, integration tests, end-to-end tests, accessibility checks, and production builds. Add meaningful tests for critical new behavior using existing project conventions.

Exercise navigation, authentication, permissions, supported CRUD operations, validation, search, filters, pagination, asynchronous states, network failure recovery, and duplicate submission prevention. Check browser console errors and broken assets. Test only against authorized environments and data.

Use browser automation and screenshots when available. Inspect actual rendered screens on mobile and desktop. Review hierarchy, typography, alignment, spacing, contrast, density, component consistency, interaction clarity, and product-specific identity. Remove unnecessary decoration. Fix issues and re-run relevant checks. Do not stop at the first functional implementation.

Never claim a test passed, an integration works, or a screen was visually inspected unless verified. Record blocked or unexecuted checks.

## 14. Definition of done

Before calling the frontend shippable, verify:

- Essential user journeys work end to end against supported backend capabilities.
- Navigation, interactions, authentication, and permissions behave correctly.
- Applicable loading, empty, success, validation, and error states are implemented.
- No unexplained placeholder controls or mock-only production flows remain.
- The visual identity is distinctive, coherent, and appropriate to the product.
- Components and tokens are reusable and maintainable.
- Responsive behavior and accessibility have been tested within available tooling.
- Relevant automated checks and production builds pass.
- Setup, environment variables, build commands, and deployment requirements are documented without exposing secrets.
- Remaining defects, unverified functionality, and backend dependencies are disclosed.

Do not describe the product as production-ready if essential integration, security, testing, or deployment requirements remain unresolved. Do not deploy without authorization.

## 15. Final delivery

Deliver working code and concise documentation. Summarize implemented features, user journeys, visual and architectural decisions, integrated backend services, commands to run and build, checks actually performed, significant assumptions, and unresolved limitations. Distinguish verified results from recommendations and untested behavior.

The finished product should feel intentionally designed, professionally engineered, and ready for real users once its release criteria are verified.
