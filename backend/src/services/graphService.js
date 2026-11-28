// The brain of the dependency graph. These are PURE functions: they never touch the database,
// they only take a list of tasks, which makes them very easy to test.
// tasks = [{ _id, dependsOn: [id, id] }, ...]

const id = (x) => String(x);

// The reverse of "who depends on whom":
// A -> [B, C] means B and C are waiting for A to finish.
export const buildDependentsMap = (tasks) => {
  const map = new Map();
  for (const t of tasks) {
    for (const dep of t.dependsOn || []) {
      const key = id(dep);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(id(t._id));
    }
  }
  return map;
};

// If startId is delayed, which tasks (direct or indirect) are affected?
// BFS = visit one level at a time until every dependent has been reached.
export const getDownstream = (startId, tasks) => {
  const dependents = buildDependentsMap(tasks);
  const seen = new Set();
  const queue = [id(startId)];
  while (queue.length) {
    const current = queue.shift();
    for (const next of dependents.get(current) || []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  seen.delete(id(startId));
  return [...seen];
};

// If taskId were made to depend on newDependsOn, would that create a loop (a cycle)?
// Loop = A needs B and B needs A: neither could ever start.
export const wouldCreateCycle = (taskId, newDependsOn, tasks) => {
  const byId = new Map(tasks.map((t) => [id(t._id), t]));
  const target = id(taskId);
  const visited = new Set();
  const stack = (newDependsOn || []).map(id);
  while (stack.length) {
    const current = stack.pop();
    if (current === target) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const t = byId.get(current);
    for (const dep of (t && t.dependsOn) || []) stack.push(id(dep));
  }
  return false;
};
