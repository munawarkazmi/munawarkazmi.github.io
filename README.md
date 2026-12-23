# munawarkazmi.com

The personal portfolio of **Munawar Kazmi**, Robotics & AI Engineer.

Hand-written HTML, CSS, and JavaScript. No frameworks, no build step, no dependencies:
the page you see is the code in this repository, served by GitHub Pages behind a custom
domain.

**Visit: [munawarkazmi.com](https://munawarkazmi.com)**

Featured there:

- [legibility-bounds](https://github.com/munawarkazmi/legibility-bounds): certified upper bounds on legibility
- [legible-motion-bench](https://github.com/munawarkazmi/legible-motion-bench): what clarity costs a robot
- [plan-failure-bench](https://github.com/munawarkazmi/plan-failure-bench): how LLM planners fail ([DOI](https://doi.org/10.5281/zenodo.21756817))
- [llm-nav-shield](https://github.com/munawarkazmi/llm-nav-shield): detect, recover, or halt
- [toolcall-contract](https://github.com/munawarkazmi/toolcall-contract): tool calls that silently aren't right
- [ROS2 Dynamic Path Planning](https://github.com/munawarkazmi/ros2-dynamic-path-planning)
- [ROS2 LLM Safety Verifier](https://github.com/munawarkazmi/ros2-llm-safety-verifier)
- [exact-predicates](https://github.com/munawarkazmi/exact-predicates): when floating point lies
- [ESP32-CAM Motion Detector](https://github.com/munawarkazmi/esp32-cam-motion-detector)
- [Safina Portal](https://github.com/munawarkazmi/safina-portal-showcase)

Plain-language guides to ten of these live at
[munawarkazmi.com/projects/guides.html](https://munawarkazmi.com/projects/guides.html).

Every number on the site comes from one of those repositories.
[tools/drift.py](tools/drift.py) checks that they still agree: it fails if a
stated figure no longer appears upstream, if a chart's generator or data has
been committed more recently than the copy served here, or if the sitemap
dates have fallen behind the pages. It is a check, not a build step; the page
is still the code in this repository.

The drawings on the home page are programs, not pictures. Each is a small 3D
scene (assets/ink.js) rendered as an ink drawing: the scene is drawn into a
buffer of surface normals and part numbers, and a second pass turns that into
linework, flat fills and halftone. They assemble part by part, then play a
short story on a loop. Any of them can be turned by dragging. On the opening
drawing a click on the floor drops a crate: the route is planned again with A*
on a 25 cm grid of that floor, from where the robot stands if it is already
driving, and if no route exists the robot halts and says so. Down the home
page a small robot follows a route planned round the text as the page is
scrolled, and each project's drawing assembles as it comes up the screen. They are illustrations of the projects and say so in
the file: nothing in them is a result from the repositories above. Under each
is a still image, shown when WebGL is not available. The D* Lite and A* toy
lives on its project page; [tools/test_replan_lab.js](tools/test_replan_lab.js)
checks its planners against Dijkstra over random maps.

Every page has a light and a dark theme: the button at the end of the top bar switches between them, the choice is remembered on the visitor's device, and with no choice the page follows the system. Moving from one page to another raises a sheet on which a short route is drawn while the next page loads.

Pressing / or Ctrl+K on any page opens a jump box that lists every page, project, guide, demo, film and file; it reads assets/site-index.js, which tools/make_site_index.py rebuilds from the pages. A small route in the corner fills in as pages are visited, each project page ends with the project before and after it, three of the demos carry a challenge with a count kept on the visitor's device, and there is a sound switch that is off until asked for. All of that is in assets/reach.js. What it remembers stays in the visitor's browser and is sent nowhere.

The home page opens with a grid of the eight demos, each linking to its
place on the project page, and every demo page links to the next so they can
be walked in a row (assets/lab-tour.js). assets/motion.js lets content
below the fold rise into place, counts the headline numbers up once, and
grows the bars; it is skipped under prefers-reduced-motion and without it
nothing is hidden. Seven project pages go further
and run the project's own algorithm, ported line for line: the safety
verifier page replays the committed model proposals through a JavaScript port of the verifier, the llm-nav-shield page
runs the whole detect, recover or halt loop with the same A* and reference
checker, the exact-predicates page runs the committed adversarial corpus
through both the float and the exact predicate, the toolcall-contract
page runs both validator layers on the committed model replies, and the
plan-failure-bench page walks the committed plans through the checker. The
ESP32-CAM page runs the detection firmware's downsampler and detector on the
visitor's own camera, or on a synthetic scene, in the browser. The
legibility-bounds page shows the committed certified intervals and grades a
typed planner score against them; the lattice is not rebuilt there. Their data
files are generated from the sibling repositories by
`tools/make_*_lab_data.js`, and the matching `tools/test_*_lab.js` require
the ports to reproduce every committed verdict, bucket, interval and
recovered path.

All content and design, all rights reserved.

The headline typeface is Instrument Serif (SIL Open Font License) with one change made here: the numeral 1 has a longer flag, so that 116 is not read as ll6. The changed file is assets/fonts/instrument-serif-400.woff2, and it names itself Instrument Serif MK.
