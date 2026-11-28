import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDependentsMap,
  getDownstream,
  wouldCreateCycle,
} from "../src/services/graphService.js";

describe("graphService (pure dependency graph reasoning)", () => {
  it("buildDependentsMap maps each prerequisite to tasks waiting on it", () => {
    const tasks = [
      { _id: "A", dependsOn: [] },
      { _id: "B", dependsOn: ["A"] },
      { _id: "C", dependsOn: ["A"] },
      { _id: "D", dependsOn: ["B", "C"] },
    ];

    const map = buildDependentsMap(tasks);
    assert.deepEqual(map.get("A"), ["B", "C"]);
    assert.deepEqual(map.get("B"), ["D"]);
    assert.deepEqual(map.get("C"), ["D"]);
    assert.equal(map.get("D"), undefined);
  });

  it("getDownstream traces linear chains A -> B -> C via BFS", () => {
    const tasks = [
      { _id: "A", dependsOn: [] },
      { _id: "B", dependsOn: ["A"] },
      { _id: "C", dependsOn: ["B"] },
    ];

    assert.deepEqual(getDownstream("A", tasks), ["B", "C"]);
    assert.deepEqual(getDownstream("B", tasks), ["C"]);
    assert.deepEqual(getDownstream("C", tasks), []);
  });

  it("getDownstream deduplicates diamond graphs without revisiting nodes", () => {
    const tasks = [
      { _id: "A", dependsOn: [] },
      { _id: "B", dependsOn: ["A"] },
      { _id: "C", dependsOn: ["A"] },
      { _id: "D", dependsOn: ["B", "C"] },
      { _id: "E", dependsOn: [] },
    ];

    const affected = getDownstream("A", tasks);
    assert.deepEqual(affected, ["B", "C", "D"]);
    assert.equal(affected.includes("E"), false);
  });

  it("getDownstream terminates safely if existing data contains a cycle", () => {
    const tasks = [
      { _id: "A", dependsOn: ["B"] },
      { _id: "B", dependsOn: ["A"] },
    ];

    const affected = getDownstream("A", tasks);
    assert.deepEqual(affected, ["B"]);
  });

  it("wouldCreateCycle detects self-dependencies, direct loops, and transitive loops", () => {
    const tasks = [
      { _id: "A", dependsOn: [] },
      { _id: "B", dependsOn: ["A"] },
      { _id: "C", dependsOn: ["B"] },
      { _id: "D", dependsOn: [] },
    ];

    // Self-dependency: A depends on A
    assert.equal(wouldCreateCycle("A", ["A"], tasks), true);

    // Direct loop: B already depends on A, so making A depend on B creates A <-> B
    assert.equal(wouldCreateCycle("A", ["B"], tasks), true);

    // Transitive loop: A -> B -> C, so making A depend on C creates A -> B -> C -> A
    assert.equal(wouldCreateCycle("A", ["C"], tasks), true);

    // Valid acyclic edges
    assert.equal(wouldCreateCycle("D", ["C"], tasks), false);
    assert.equal(wouldCreateCycle("C", ["A", "B"], tasks), false);
  });
});
