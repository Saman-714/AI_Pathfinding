from collections import deque
from heapq import heappop, heappush

from maze import get_neighbors


def _reconstruct_path(parent, start, goal):
	"""
	Reconstructs the shortest path from start to goal using a parent map.
	
	Args:
		parent (dict): Maps each cell to its parent cell in the search tree
		start (tuple): Starting position (row, col)
		goal (tuple): Goal position (row, col)
	
	Returns:
		list: Ordered list of cells from start to goal, or empty list if no path exists
	"""
	# Check if goal was ever reached (no entry means unreachable)
	if goal not in parent:
		return []

	# Backtrack from goal to start using parent pointers
	path = []
	current = goal
	while current is not None:
		path.append(current)
		current = parent[current]

	# Reverse to get path from start to goal
	path.reverse()
	
	# Validate that we actually reached the goal from the start
	if path and path[0] != start:
		return []
	return path


def bfs(maze, start, goal):
	"""
	Breadth-First Search (BFS) - Explores level by level using a queue (FIFO).
	Guarantees shortest path in unweighted graphs and explores all nodes at depth d before depth d+1.
	
	Time Complexity: O(V + E) where V = cells, E = edges
	Space Complexity: O(V) for the queue and visited set
	
	Args:
		maze (list[list[int]]): 2D grid where 0 = walkable, 1 = wall
		start (tuple): Starting position (row, col)
		goal (tuple): Goal position (row, col)
	
	Returns:
		dict: {"path": [...], "explored": [...], "cost": int}
			- path: Shortest path from start to goal (empty if unreachable)
			- explored: All cells visited in traversal order
			- cost: Path length
	"""
	# Initialize BFS structures
	queue = deque([start])  # FIFO queue for level-by-level exploration
	visited = {start}  # Track visited cells to avoid revisits
	parent = {start: None}  # Store parent pointers for path reconstruction
	explored = []  # Record order of exploration (for visualization)

	# Process queue level by level
	while queue:
		# Dequeue from front (FIFO = breadth-first)
		current = queue.popleft()
		explored.append(current)

		# Goal found - stop search
		if current == goal:
			break

		# Explore all unvisited neighbors
		for neighbor in get_neighbors(maze, current[0], current[1]):
			if neighbor not in visited:
				visited.add(neighbor)
				parent[neighbor] = current
				queue.append(neighbor)

	# Reconstruct path and return results
	path = _reconstruct_path(parent, start, goal)
	return {"path": path, "explored": explored, "cost": len(path)}


def dfs(maze, start, goal):
	"""
	Depth-First Search (DFS) - Explores deeply along branches using a stack (LIFO).
	Uses significantly less memory than BFS but may not find shortest path.
	
	Time Complexity: O(V + E) where V = cells, E = edges
	Space Complexity: O(h) where h = maximum depth (more memory efficient than BFS)
	
	Args:
		maze (list[list[int]]): 2D grid where 0 = walkable, 1 = wall
		start (tuple): Starting position (row, col)
		goal (tuple): Goal position (row, col)
	
	Returns:
		dict: {"path": [...], "explored": [...], "cost": int}
			- path: Path from start to goal (may not be shortest)
			- explored: All cells visited in traversal order
			- cost: Path length
	"""
	# Initialize DFS structures
	stack = [start]  # LIFO stack for depth-first exploration
	visited = {start}  # Track visited cells to avoid cycles
	parent = {start: None}  # Store parent pointers for path reconstruction
	explored = []  # Record order of exploration (for visualization)

	# Process stack (depth-first)
	while stack:
		# Pop from top (LIFO = depth-first)
		current = stack.pop()
		explored.append(current)

		# Goal found - stop search
		if current == goal:
			break

		# Explore neighbors in reverse order (to maintain left-to-right traversal)
		# We reverse because stack is LIFO, so we need to push in reverse order
		for neighbor in reversed(get_neighbors(maze, current[0], current[1])):
			if neighbor not in visited:
				visited.add(neighbor)
				parent[neighbor] = current
				stack.append(neighbor)

	# Reconstruct path and return results
	path = _reconstruct_path(parent, start, goal)
	return {"path": path, "explored": explored, "cost": len(path)}


def _dls(maze, current, goal, limit, path_set, parent, explored):
	"""
	Depth-Limited Search (DLS) - Recursive helper for IDS.
	Explores up to a specified depth limit without using a visited set (to allow re-exploration).
	
	Args:
		maze (list[list[int]]): 2D grid where 0 = walkable, 1 = wall
		current (tuple): Current cell position (row, col)
		goal (tuple): Goal position (row, col)
		limit (int): Maximum depth to explore from current node
		path_set (set): Current path to track cycle detection (not global visited)
		parent (dict): Map to store parent pointers
		explored (list): Record of all explored nodes
	
	Returns:
		bool: True if goal found within depth limit, False otherwise
	"""
	# Record this node in exploration order
	explored.append(current)

	# Success case: reached goal
	if current == goal:
		return True
	
	# Failure case: depth limit reached without finding goal
	if limit == 0:
		return False

	# Recursively explore neighbors up to limit-1 depth
	for neighbor in get_neighbors(maze, current[0], current[1]):
		# Skip neighbors already in current path (cycle detection)
		if neighbor in path_set:
			continue

		# Mark neighbor as part of current path and explore
		parent[neighbor] = current
		path_set.add(neighbor)
		found = _dls(maze, neighbor, goal, limit - 1, path_set, parent, explored)
		if found:
			return True
		# Backtrack: remove from path to allow re-exploration at different depths
		path_set.remove(neighbor)

	return False


def ids(maze, start, goal):
	"""
	Iterative Deepening Search (IDS) - Combines BFS's optimality with DFS's memory efficiency.
	Repeatedly runs depth-limited search with increasing depth limits until goal is found.
	Guarantees shortest path while using O(depth) memory instead of O(nodes).
	
	Time Complexity: O(b^d) where b = branching factor, d = depth to goal
	Space Complexity: O(d) - much better than BFS's O(b^d)
	
	Args:
		maze (list[list[int]]): 2D grid where 0 = walkable, 1 = wall
		start (tuple): Starting position (row, col)
		goal (tuple): Goal position (row, col)
	
	Returns:
		dict: {"path": [...], "explored": [...], "cost": int}
			- path: Shortest path from start to goal (empty if unreachable)
			- explored: All cells visited across all depth-limited iterations
			- cost: Path length
	"""
	explored = []  # Accumulated exploration from all iterations
	limit = 0  # Start with depth limit 0
	max_depth = len(maze) * len(maze[0]) if maze and maze[0] else 0  # Upper bound on solution depth

	# Incrementally increase depth limit until goal is found or max depth exceeded
	while limit <= max_depth:
		parent = {start: None}  # Fresh parent map for this iteration
		iteration_explored = []  # Nodes explored in this specific iteration
		path_set = {start}  # Nodes in current path (for cycle detection)

		# Run depth-limited search with current limit
		found = _dls(maze, start, goal, limit, path_set, parent, iteration_explored)
		
		# Accumulate exploration results (includes re-explored nodes from previous iterations)
		explored.extend(iteration_explored)

		# Goal found - reconstruct and return path
		if found:
			path = _reconstruct_path(parent, start, goal)
			return {"path": path, "explored": explored, "cost": len(path)}

		# Increase limit for next iteration
		limit += 1

	# No path found within max_depth
	return {"path": [], "explored": explored, "cost": 0}


def astar(maze, start, goal):
	"""
	A* Search - Best-first search using f(n) = g(n) + h(n).
	g(n) = actual cost from start to current node
	h(n) = heuristic estimate from current node to goal
	Uses Manhattan distance as admissible heuristic (never overestimates).
	Optimal when heuristic is admissible and consistent.
	
	Time Complexity: O(b^d) with good heuristic (much better than uninformed search)
	Space Complexity: O(b^d) for the priority queue
	
	Args:
		maze (list[list[int]]): 2D grid where 0 = walkable, 1 = wall
		start (tuple): Starting position (row, col)
		goal (tuple): Goal position (row, col)
	
	Returns:
		dict: {"path": [...], "explored": [...], "cost": int}
			- path: Shortest path from start to goal (empty if unreachable)
			- explored: All cells visited (in order evaluated by priority)
			- cost: Path length
	"""
	# Manhattan distance heuristic: |x1-x2| + |y1-y2|
	# Admissible for grid without diagonal movement (never overestimates)
	def heuristic(cell):
		return abs(cell[0] - goal[0]) + abs(cell[1] - goal[1])

	# Initialize priority queue with (f_score, g_score, node)
	# Priority = g + h gives best-first behavior
	open_set = []
	heappush(open_set, (heuristic(start), 0, start))
	
	visited = set()  # Nodes already expanded (not just discovered)
	parent = {start: None}  # Store parent pointers for path reconstruction
	g_score = {start: 0}  # Actual cost from start to each node
	explored = []  # Record expansion order (for visualization)

	# Process nodes in order of lowest f-score
	while open_set:
		# Pop node with lowest f-score (f = g + h)
		_, current_cost, current = heappop(open_set)

		# Skip if already expanded (handles duplicate entries in heap)
		if current in visited:
			continue

		# Mark as expanded and record for visualization
		visited.add(current)
		explored.append(current)

		# Goal found - stop search
		if current == goal:
			break

		# Examine all neighbors
		for neighbor in get_neighbors(maze, current[0], current[1]):
			# Calculate tentative g-score (cost to reach neighbor via current)
			tentative_g = current_cost + 1
			
			# Skip if neighbor already fully evaluated with better cost
			if neighbor in visited and tentative_g >= g_score.get(neighbor, float("inf")):
				continue

			# Only add to queue if we found a better path to this neighbor
			if tentative_g < g_score.get(neighbor, float("inf")):
				g_score[neighbor] = tentative_g
				parent[neighbor] = current
				# Add to queue with f-score = g + h
				heappush(open_set, (tentative_g + heuristic(neighbor), tentative_g, neighbor))

	# Reconstruct path and return results
	path = _reconstruct_path(parent, start, goal)
	return {"path": path, "explored": explored, "cost": len(path)}

