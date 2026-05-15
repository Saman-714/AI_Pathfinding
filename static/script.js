/**
 * Pac-Man AI Search Algorithm Visualizer - Frontend Logic
 * 
 * This module provides the interactive interface for the AI search algorithm visualizer.
 * It handles:
 * - Grid rendering with CSS Grid layout
 * - Algorithm execution via API calls to /solve endpoint
 * - Animation orchestration (explored cells → path cells)
 * - User interaction (algorithm selection, speed control, maze editing)
 * - Performance measurement and display
 * 
 * Architecture:
 * 1. Page Load: initializePage() fetches default maze and wires event listeners
 * 2. User Interaction: Button clicks trigger runAlgorithm() or runAllAlgorithms()
 * 3. Execution: solveAlgorithm() sends request to backend, retrieves results
 * 4. Animation: animateSequence() plays explored cells, then path cells with speed control
 * 5. Display: updateStatCard() shows nodes explored, path cost, and execution time
 * 
 * Maze Editing:
 * - toggleEditMode() enables click-to-edit cells
 * - getCurrentMazeFromGrid() captures edited maze state before running algorithms
 * 
 * Cancellation:
 * - activeRunToken system allows cancelling previous runs if user starts a new one
 * - Prevents UI glitches from overlapping animations
 */

/**
 * DOM Elements - Cached references to avoid repeated querySelector calls.
 * Improves performance and simplifies code readability.
 */
const gridElement = document.getElementById("maze-grid");
const speedSlider = document.getElementById("speed-slider");
const resetButton = document.getElementById("reset-btn");
const runAllButton = document.getElementById("run-all-btn");
const editMazeBtn = document.getElementById("edit-maze-btn");
const algorithmInfo = document.getElementById("algorithm-info");
const algorithmButtons = Array.from(document.querySelectorAll("[data-algorithm]"));
const statCards = new Map(
	Array.from(document.querySelectorAll("[data-algorithm-card]")).map((card) => [card.dataset.algorithmCard, card]),
);

/**
 * Human-readable descriptions of each algorithm.
 * Displayed in the sidebar when user selects an algorithm.
 */
const algorithmDescriptions = {
	bfs: "BFS — Queue — Optimal & Complete",
	dfs: "DFS — Stack — Not optimal, not complete in deep spaces",
	ids: "IDS — Depth-Limited DFS — Optimal & Complete",
	astar: "A* — Priority Queue + Heuristic — Optimal with an admissible heuristic",
};

/**
 * List of all available algorithms.
 * Used for Run All feature to execute each algorithm sequentially.
 */
const algorithms = ["bfs", "dfs", "ids", "astar"];

// Global state variables
let mazeData = null;  // Current maze data: {maze: 2D array, start: tuple, goal: tuple}
let activeRunToken = 0;  // Token to cancel previous runs (increment on new run)
let runningAlgorithm = null;  // Name of currently running algorithm
let editMode = false;  // Whether user is in maze editing mode

/**
 * Calculates animation speed in milliseconds per cell.
 * Inverts slider value: min=fast, max=slow (101-sliderValue formula).
 * 
 * @returns {number} Delay in milliseconds for each cell animation (minimum 1ms)
 */
function getSpeed() {
	return Math.max(1, 101 - (Number(speedSlider.value) || 1));
}

/**
 * Enables/disables algorithm buttons based on whether a run is in progress.
 * Prevents user from starting multiple concurrent searches.
 * 
 * @param {boolean} isRunning - True if any algorithm is currently running
 */
function setButtonState(isRunning) {
	algorithmButtons.forEach((button) => {
		button.disabled = isRunning;
		button.classList.toggle("running", isRunning && button.dataset.algorithm === runningAlgorithm);
		button.classList.toggle("active", button.dataset.algorithm === runningAlgorithm);
	});

	runAllButton.disabled = isRunning;
	resetButton.disabled = isRunning;
	editMazeBtn.disabled = isRunning;
}

/**
 * Updates UI to show which algorithm is currently running.
 * Updates sidebar description and highlights button.
 * 
 * @param {string} algorithm - Algorithm name (bfs, dfs, ids, astar)
 */
function setRunningAlgorithm(algorithm) {
	runningAlgorithm = algorithm;
	if (algorithmInfo) {
		algorithmInfo.textContent = algorithmDescriptions[algorithm] || "Select an algorithm to view details.";
	}
	algorithmButtons.forEach((button) => {
		button.classList.toggle("active", button.dataset.algorithm === algorithm);
		button.classList.toggle("running", button.dataset.algorithm === algorithm);
	});
}

/**
 * Clears running algorithm state and removes UI highlighting.
 * Called when algorithm completes or is interrupted.
 */
function clearRunningAlgorithm() {
	runningAlgorithm = null;
	algorithmButtons.forEach((button) => {
		button.classList.remove("active", "running");
	});
}

/**
 * Resets all stat cards to "--" and removes completion animation.
 * Called when user resets or starts a new run.
 */
function resetStatCards() {
	algorithms.forEach((algorithm) => {
		const card = statCards.get(algorithm);
		if (!card) {
			return;
		}

		card.classList.remove("complete");
		const nodes = card.querySelector(".stat-nodes");
		const cost = card.querySelector(".stat-cost");
		const time = card.querySelector(".stat-time");
		nodes.textContent = "---";
		cost.textContent = "---";
		time.textContent = "---";
	});
}

/**
 * Triggers completion animation on a stat card.
 * Plays card-enter CSS animation when algorithm finishes.
 * 
 * @param {string} algorithm - Algorithm name to mark as complete
 */
function markCardComplete(algorithm) {
	const card = statCards.get(algorithm);
	if (!card) {
		return;
	}

	card.classList.remove("complete");
	void card.offsetWidth;
	card.classList.add("complete");
}

/**
 * Renders the maze grid as CSS Grid divs.
 * Creates individual cell elements with appropriate CSS classes (wall/empty/start/goal).
 * Sets up click handlers for maze editing mode.
 * Dynamically calculates grid columns based on maze width.
 * 
 * @param {Array<Array<number>>} maze - 2D array where 1=wall, 0=empty
 * @param {Array<number>} start - [row, col] of start position
 * @param {Array<number>} goal - [row, col] of goal position
 */
function buildGrid(maze, start, goal) {
	// Clear previous grid and temporarily add loading state
	gridElement.innerHTML = "";
	gridElement.classList.add("is-rerendering");
	gridElement.style.gridTemplateColumns = `repeat(${maze[0].length}, 28px)`;

	// Create cell element for each maze position
	for (let row = 0; row < maze.length; row += 1) {
		for (let col = 0; col < maze[row].length; col += 1) {
			const cell = document.createElement("div");
			cell.className = "cell";
			cell.id = `cell-${row}-${col}`;  // Unique ID for animation targeting

			// Apply wall/empty class based on maze value
			if (maze[row][col] === 1) {
				cell.classList.add("wall");
			} else {
				cell.classList.add("empty");
			}

			// Mark start position (green)
			if (row === start[0] && col === start[1]) {
				cell.classList.add("start");
			}

			// Mark goal position (red)
			if (row === goal[0] && col === goal[1]) {
				cell.classList.add("goal");
			}

			// Add click handler for maze editing (only applies in edit mode)
			cell.addEventListener("click", () => {
				handleCellEdit(row, col);
			});

			gridElement.appendChild(cell);
		}
	}

	// Remove loading state after DOM update completes
	requestAnimationFrame(() => {
		gridElement.classList.remove("is-rerendering");
	});
}

function clearOverlay() {
	if (!mazeData) {
		return;
	}

	const goalCell = document.getElementById(`cell-${mazeData.goal[0]}-${mazeData.goal[1]}`);
	if (goalCell) {
		goalCell.classList.remove("goal-reached");
	}

	buildGrid(mazeData.maze, mazeData.start, mazeData.goal);
}

/**
 * Reads current maze state from DOM and returns as 2D array.
 * Used in edit mode to get the modified maze before sending to backend.
 * Iterates through all cells and checks wall class to determine value.
 * 
 * @returns {Array<Array<number>>} Current maze with 1=wall, 0=empty
 */
function getCurrentMazeFromGrid() {
	const rows = mazeData.maze.length;
	const cols = mazeData.maze[0].length;
	const currentMaze = [];

	// Build maze from DOM cell classes
	for (let row = 0; row < rows; row += 1) {
		currentMaze[row] = [];
		for (let col = 0; col < cols; col += 1) {
			const cell = document.getElementById(`cell-${row}-${col}`);
			// Check if cell has "wall" class, otherwise it's empty (0)
			currentMaze[row][col] = cell && cell.classList.contains("wall") ? 1 : 0;
		}
	}

	return currentMaze;
}

/**
 * Toggles maze editing mode on/off.
 * Disables algorithm buttons, resets stats, and adds edit-mode styling to grid.
 * Allows user to click cells to toggle walls.
 */
function toggleEditMode() {
	editMode = !editMode;
	editMazeBtn.classList.toggle("active", editMode);
	resetStatCards();  // Clear stats when entering/exiting edit mode
	clearRunningAlgorithm();

	// Add/remove edit-mode class for CSS styling (cursor changes, hover effects)
	if (editMode) {
		gridElement.classList.add("edit-mode");
	} else {
		gridElement.classList.remove("edit-mode");
	}
}

/**
 * Handles cell click in edit mode - toggles wall/empty.
 * Prevents editing of start and goal cells.
 * 
 * @param {number} row - Row coordinate of clicked cell
 * @param {number} col - Column coordinate of clicked cell
 */
function handleCellEdit(row, col) {
	if (!editMode || !mazeData) {
		return;
	}

	// Protect start and goal cells from being edited
	if ((row === mazeData.start[0] && col === mazeData.start[1]) ||
		(row === mazeData.goal[0] && col === mazeData.goal[1])) {
		return;
	}

	const cell = document.getElementById(`cell-${row}-${col}`);
	if (!cell) {
		return;
	}

	// Toggle between wall and empty classes
	cell.classList.toggle("wall");
	cell.classList.toggle("empty");
}

/**
 * Promise-based sleep function for animation timing.
 * Used to pause between algorithm steps.
 * 
 * @param {number} ms - Milliseconds to delay
 * @returns {Promise<void>} Resolves after delay
 */
function delay(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Applies animation class to a single cell.
 * Skips start/goal cells to preserve their color (they don't animate).
 * Removes animation classes after animation completes.
 * 
 * @param {Array<number>} cell - [row, col] of cell to animate
 * @param {string} className - "explored" or "path" class name
 */
function animateCell(cell, className) {
	const element = document.getElementById(`cell-${cell[0]}-${cell[1]}`);
	if (!element) {
		return;
	}

	// Skip animation for start and goal cells (they stay their color)
	if (element.classList.contains("start") || element.classList.contains("goal")) {
		return;
	}

	element.classList.remove("animating-explored", "animating-path");
	element.classList.add(className);
	element.classList.add(className === "explored" ? "animating-explored" : "animating-path");
	setTimeout(() => {
		element.classList.remove("animating-explored", "animating-path");
	}, 180);
}

/**
 * Animates a sequence of cells with staggered timing.
 * Each cell animates after the previous one starts, creating a wave effect.
 * Used to show the order of exploration and the path separately.
 * 
 * @param {Array<Array<number>>} cells - Array of [row, col] positions to animate
 * @param {string} className - "explored" or "path" to apply
 * @param {number} speed - Delay in milliseconds between each cell animation
 * @param {number} startingDelay - Initial delay before first cell (for staggering sequences)
 * @returns {Promise<number>} Resolves when all cells animated with total time elapsed
 */
function animateSequence(cells, className, speed, startingDelay = 0) {
	// This function only handles timing; backend provides the cell arrays
	return new Promise((resolve) => {
		if (!cells.length) {
			resolve(startingDelay);
			return;
		}

		// Schedule each cell to animate at staggered intervals
		cells.forEach((cell, index) => {
			setTimeout(() => {
				animateCell(cell, className);

				// Resolve when last cell finishes animating
				if (index === cells.length - 1) {
					resolve(startingDelay + index * speed);
				}
			}, startingDelay + index * speed);
		});
	});
}

/**
 * Updates a stat card with algorithm results.
 * Displays number of explored nodes, path cost, and execution time.
 * Triggers completion animation on the card.
 * 
 * @param {string} algorithm - Algorithm name for card lookup
 * @param {number} exploredCount - Total nodes explored
 * @param {number} pathCost - Length of final path
 * @param {number} timeTaken - Milliseconds to execute algorithm
 */
function updateStatCard(algorithm, exploredCount, pathCost, timeTaken) {
	const card = statCards.get(algorithm);
	if (!card) {
		return;
	}

	// Update displayed values
	card.querySelector(".stat-nodes").textContent = String(exploredCount);
	card.querySelector(".stat-cost").textContent = String(pathCost);
	card.querySelector(".stat-time").textContent = `${timeTaken.toFixed(2)} ms`;
	
	// Trigger card completion animation
	markCardComplete(algorithm);
}

/**
 * Sends algorithm request to backend and returns results.
 * Uses custom maze if in edit mode, otherwise uses loaded maze.
 * Includes start/goal positions for backend to handle custom mazes.
 * 
 * @param {string} algorithm - Algorithm to run (bfs, dfs, ids, astar)
 * @returns {Promise<Object>} Backend response with {path, explored, cost, time_taken}
 * @throws {Error} If API request fails
 */
async function solveAlgorithm(algorithm) {
	if (!mazeData) {
		return null;
	}

	// Use edited maze if in edit mode; otherwise use loaded maze
	const maze = editMode ? getCurrentMazeFromGrid() : mazeData.maze;

	// POST to /solve with algorithm name and optional custom maze
	const response = await fetch("/solve", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			algorithm,
			maze,
			start: mazeData.start,
			goal: mazeData.goal,
		}),
	});

	if (!response.ok) {
		throw new Error(`Failed to solve maze for ${algorithm}`);
	}

	// Backend returns explored cells, path, cost, and timing
	return response.json();
}

/**
 * Executes a single algorithm and animates the results.
 * Main orchestration function that:
 * 1. Captures edited maze if in edit mode
 * 2. Calls backend solver
 * 3. Animates explored cells, then path cells
 * 4. Updates stat card with results
 * 5. Handles cancellation via token mechanism
 * 
 * Token system allows cancelling previous runs if user clicks another algorithm quickly.
 * 
 * @param {string} algorithm - Algorithm to run (bfs, dfs, ids, astar)
 */
async function runAlgorithm(algorithm) {
	if (!mazeData) {
		return;
	}

	// Capture edited maze before running if in edit mode
	if (editMode) {
		mazeData.maze = getCurrentMazeFromGrid();
	}

	// Token allows cancelling this run if user starts a new one
	const token = ++activeRunToken;
	setRunningAlgorithm(algorithm);
	setButtonState(true);
	clearOverlay();  // Reset grid visualization from previous runs

	try {
		// Fetch results from backend
		const result = await solveAlgorithm(algorithm);
		if (token !== activeRunToken || !result) {
			return;  // Run was cancelled
		}

		// Extract data with fallbacks
		const speed = getSpeed();
		const explored = result.explored || [];
		const path = result.path || [];
		const timeTaken = Number(result.time_taken || 0);

		// Animate explored cells first (blue), then path cells (yellow)
		await animateSequence(explored, "explored", speed, 0);
		await animateSequence(path, "path", speed, explored.length * speed);

		// Check if run was cancelled during animation
		if (token !== activeRunToken) {
			return;
		}

		// Add celebration animation to goal cell
		const goalCell = document.getElementById(`cell-${mazeData.goal[0]}-${mazeData.goal[1]}`);
		if (goalCell) {
			goalCell.classList.add("goal-reached");  // Infinite pulsing animation
		}

		// Update stat card with results
		updateStatCard(algorithm, explored.length, result.cost ?? path.length, timeTaken);
	} finally {
		// Clean up UI state if this run wasn't cancelled
		if (token === activeRunToken) {
			clearRunningAlgorithm();
			setButtonState(false);
		}
	}
}

/**
 * Runs all four algorithms sequentially.
 * Clears maze between runs, shows results in all stat cards.
 * Can be interrupted by clicking "Run All" again or starting a single algorithm.
 * Uses token mechanism for cancellation.
 */
async function runAllAlgorithms() {
	if (!mazeData) {
		return;
	}

	if (editMode) {
		mazeData.maze = getCurrentMazeFromGrid();
	}

	const token = ++activeRunToken;
	setButtonState(true);

	for (const algorithm of algorithms) {
		if (token !== activeRunToken) {
			break;
		}

		setRunningAlgorithm(algorithm);
		clearOverlay();

		const result = await solveAlgorithm(algorithm);
		if (token !== activeRunToken || !result) {
			break;
		}

		const speed = getSpeed();
		const explored = result.explored || [];
		const path = result.path || [];
		const timeTaken = Number(result.time_taken || 0);

		await animateSequence(explored, "explored", speed, 0);
		await animateSequence(path, "path", speed, explored.length * speed);

		if (token !== activeRunToken) {
			break;
		}

		updateStatCard(algorithm, explored.length, result.cost ?? path.length, timeTaken);
		await delay(Math.max(180, speed * 2));
	}

	if (token === activeRunToken) {
		clearRunningAlgorithm();
		setButtonState(false);
	}
}

/**
 * Initializes the page on load.
 * Fetches initial maze data, builds grid, and wires up all event listeners.
 * Called once when DOM is ready.
 */
async function initializePage() {
	// Reset stats and show initial algorithm description
	resetStatCards();
	if (algorithmInfo) {
		algorithmInfo.textContent = algorithmDescriptions.bfs;
	}

	// Fetch default maze from backend and build initial grid visualization
	const response = await fetch("/maze");
	mazeData = await response.json();
	buildGrid(mazeData.maze, mazeData.start, mazeData.goal);

	// Wire up algorithm button listeners
	algorithmButtons.forEach((button) => {
		button.addEventListener("click", () => {
			setRunningAlgorithm(button.dataset.algorithm);
			// Run algorithm and handle errors gracefully
			runAlgorithm(button.dataset.algorithm).catch((error) => {
				console.error(error);
				clearRunningAlgorithm();
				setButtonState(false);
			});
		});
	});

	// Wire up Run All button listener
	runAllButton.addEventListener("click", () => {
		runAllAlgorithms().catch((error) => {
			console.error(error);
			clearRunningAlgorithm();
			setButtonState(false);
		});
	});

	// Wire up Reset button listener
	resetButton.addEventListener("click", () => {
		activeRunToken += 1;  // Cancel any running algorithm
		clearRunningAlgorithm();
		resetStatCards();
		clearOverlay();  // Rebuild grid to remove animations
		setButtonState(false);
	});

	// Wire up Edit Maze button listener
	editMazeBtn.addEventListener("click", () => {
		toggleEditMode();
	});
}

document.addEventListener("DOMContentLoaded", () => {
	initializePage().catch((error) => {
		console.error(error);
	});
});