"""
FastAPI backend for the Pac-Man AI Search Algorithm Visualizer.

This module provides HTTP endpoints for:
1. Serving the HTML interface
2. Getting maze data (walls, start, goal)
3. Solving the maze using BFS, DFS, IDS, or A* algorithms
4. Measuring algorithm performance (execution time, path length, nodes explored)

The backend accepts custom mazes from the frontend's Edit Maze feature,
allowing users to test algorithms on their own problem instances.
"""

from pathlib import Path
import time

from fastapi import FastAPI, Request
from fastapi import HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

from algorithms import astar, bfs, dfs, ids
from maze import GOAL, MAZE, START


BASE_DIR = Path(__file__).resolve().parent

# Initialize FastAPI application
app = FastAPI()

# Mount static files directory (CSS, JavaScript)
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")

# Configure Jinja2 templates for HTML rendering
templates = Jinja2Templates(directory=str(BASE_DIR / "template"))


# Mapping of algorithm names to their solver functions
ALGORITHMS = {
    "bfs": bfs,
    "dfs": dfs,
    "ids": ids,
    "astar": astar,
}


class SolveRequest(BaseModel):
	"""
	Request payload for the /solve endpoint.
	
	Attributes:
		algorithm (str): Name of algorithm to run (bfs, dfs, ids, astar)
		maze (list[list[int]] | None): Optional custom maze; uses default if None
		start (tuple[int, int] | None): Optional start position; uses default if None
		goal (tuple[int, int] | None): Optional goal position; uses default if None
	"""
	algorithm: str
	maze: list[list[int]] | None = None
	start: tuple[int, int] | None = None
	goal: tuple[int, int] | None = None


@app.get("/", response_class=HTMLResponse)
def read_root(request: Request):
	"""
	Serves the main HTML interface.
	
	Returns the rendered Jinja2 template that contains the sidebar, stats cards,
	and interactive maze grid. The client-side JavaScript handles all visualization.
	
	Args:
		request (Request): FastAPI request object (required by Jinja2)
	
	Returns:
		HTML: Rendered index.html template
	"""
	return templates.TemplateResponse("index.html", {"request": request})


@app.get("/maze")
def read_maze():
	"""
	Returns the initial maze data.
	
	Provides the default maze grid along with start and goal positions.
	The frontend uses this on page load to initialize the grid visualization.
	
	Returns:
		dict: {"maze": 2D list, "start": tuple, "goal": tuple}
	"""
	return {"maze": MAZE, "start": START, "goal": GOAL}


@app.post("/solve")
def solve_maze(payload: SolveRequest):
	"""
	Solves the maze using the specified algorithm.
	
	Accepts an algorithm name and optional custom maze data from the frontend's
	Edit Maze feature. Runs the algorithm and measures execution time.
	
	Args:
		payload (SolveRequest): Contains algorithm name and optional maze/start/goal
	
	Returns:
		dict: {
			"path": list of cells from start to goal (empty if unreachable),
			"explored": all cells visited during search (for visualization),
			"cost": length of path,
			"time_taken": milliseconds elapsed during algorithm execution
		}
	
	Raises:
		HTTPException: 400 if algorithm name is not recognized
	"""
	# Extract and validate algorithm name
	algorithm_name = payload.algorithm.lower()
	solver = ALGORITHMS.get(algorithm_name)

	if solver is None:
		raise HTTPException(status_code=400, detail=f"Unsupported algorithm: {algorithm_name}")

	# Use custom maze if provided; otherwise use default
	maze = payload.maze if payload.maze is not None else MAZE
	start = tuple(payload.start) if payload.start is not None else START
	goal = tuple(payload.goal) if payload.goal is not None else GOAL

	# Measure execution time using wall-clock time
	started_at = time.time()
	result = solver(maze, start, goal)
	elapsed = (time.time() - started_at) * 1000  # Convert to milliseconds

	# Return algorithm results with timing data
	return {
		**result,
		"time_taken": elapsed,
	}

