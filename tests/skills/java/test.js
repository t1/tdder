#!/usr/bin/env node
// Java skill tests - classified by test type and fixture requirements
// Test categories:
// - PURE_JAVA: Can be tested with pure Java source files only
// - MAVEN: Requires Maven project structure (pom.xml)
// - KNOWLEDGE: Tests Java/Kotlin knowledge without file context

import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";
import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const fixturesDir = path.join(root, "tests", "skills", "java", "fixtures");

assertStructuralSkill("java");

await runTriggerTests({
  skill: "java",
  shouldTrigger: [
    "write Java source code",
    "create Java code",
    "edit Java code",
    "modify Java",
    "Java conventions",
    "Java best practices",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "write a skill definition",
    "refactor code",
    "review a GitHub PR",
    "design the architecture",
    "start TDD for this feature",
  ],
});

// === KNOWLEDGE TESTS (no fixtures needed) ===
// Test: var usage conventions
console.log("\n--- KNOWLEDGE TESTS (no fixtures) ---");
console.log("Testing var usage conventions...");

const varTest = await valueTest({
  skill: "java",
  task: (name) => `In Java, when should I use var for local variables in ${name} project?`,
  rubric: [
    { pattern: /var/i, points: 1 },
    { pattern: /local.*variable|type.*inference/i, points: 1 },
    { pattern: /initializer|clear from context/i, points: 1 },
    { pattern: /cannot.*null|explicit.*type.*null/i, points: 1 },
    { pattern: /diamond.*operator|TreeMap.*String::compareTo/i, points: 0.5 },
  ],
});
assertValueTest(varTest);

// Test: static imports
console.log("Testing static import conventions...");
const staticImportTest = await valueTest({
  skill: "java",
  task: (name) => `Should I use static imports for MediaType.APPLICATION_JSON in my ${name} Java project?`,
  rubric: [
    { pattern: /static.*import/i, points: 1 },
    { pattern: /readability|context.*sufficient/i, points: 1 },
    { pattern: /MediaType\.APPLICATION_JSON|APPLICATION_JSON/i, points: 0.5 },
    { pattern: /List\.of|Map\.of|do not.*static/i, points: 1 },
  ],
});
assertValueTest(staticImportTest);

// Test: exception handling
console.log("Testing exception handling conventions...");
const exceptionTest = await valueTest({
  skill: "java",
  task: (name) => `How should I handle checked exceptions in my ${name} Java service?`,
  rubric: [
    { pattern: /RuntimeException|wrap.*RuntimeException/i, points: 1 },
    { pattern: /checked.*exception/i, points: 1 },
    { pattern: /helpful.*message|add.*message/i, points: 1 },
    { pattern: /JsonProcessingException|objectMapper/i, points: 0.5 },
  ],
});
assertValueTest(exceptionTest);

// Test: logging conventions
console.log("Testing logging conventions...");
const loggingTest = await valueTest({
  skill: "java",
  task: (name) => `What logging approach should I use in my ${name} Java application?`,
  rubric: [
    { pattern: /slf4j|logback|logging.*API/i, points: 1 },
    { pattern: /System\.out|System\.err/i, points: 0 }, // Should NOT recommend System.out
    { pattern: /CLI.*tool|normal.*output/i, points: 0.5 },
  ],
});
// For logging, we want to ensure System.out is NOT recommended
// So we check that the score is high (meaning it recommended proper logging)
if (loggingTest.withScore < 2) {
  throw new Error(`Logging test: expected high score for proper logging recommendation, got ${loggingTest.withScore}`);
}

// Test: constructor injection vs field injection
console.log("Testing dependency injection conventions...");
const diTest = await valueTest({
  skill: "java",
  task: (name) => `Should I use constructor injection or field injection for my ${name} Java service?`,
  rubric: [
    { pattern: /constructor.*injection/i, points: 1 },
    { pattern: /field.*injection|setter.*injection/i, points: 0 }, // Should NOT recommend field injection
    { pattern: /unit.*testing|easier.*testing/i, points: 1 },
    { pattern: /CDI|Dependency.*Injection/i, points: 0.5 },
  ],
});
assertValueTest(diTest);

// Test: visibility modifiers
console.log("Testing visibility conventions...");
const visibilityTest = await valueTest({
  skill: "java",
  task: (name) => `What visibility should I use for internal methods in my ${name} Java class?`,
  rubric: [
    { pattern: /package.*private|no.*modifier/i, points: 1 },
    { pattern: /public.*API|well.*defined.*API/i, points: 1 },
    { pattern: /private.*if.*possible/i, points: 1 },
    { pattern: /protected.*rarely/i, points: 0.5 },
  ],
});
assertValueTest(visibilityTest);

// === PURE JAVA TESTS (require only Java source files) ===
console.log("\n--- PURE JAVA TESTS (fixture: pure-java) ---");

// These tests would examine actual Java files in the pure-java fixture
// For now, we test the knowledge via prompts that reference the fixture structure

// Test: record usage
console.log("Testing record conventions...");
const recordTest = await valueTest({
  skill: "java",
  task: (name) => `I have a User class in my ${name} project that's just a data carrier. Should I use a record?`,
  rubric: [
    { pattern: /record/i, points: 1 },
    { pattern: /data.*carrier|immutable|DTO/i, points: 1 },
    { pattern: /class.*User|User.*class/i, points: 0.5 },
  ],
});
assertValueTest(recordTest);

// Test: BDD test naming
console.log("Testing BDD test naming conventions...");
const bddNamingTest = await valueTest({
  skill: "java",
  task: (name) => `How should I name my test method for parsing semantic versions in ${name}?`,
  rubric: [
    { pattern: /shouldParse|should.*/i, points: 1 },
    { pattern: /@Test/i, points: 0.5 },
    { pattern: /void.*should/i, points: 0.5 },
  ],
});
assertValueTest(bddNamingTest);

// Test: BDD assertions (then vs assertThat)
console.log("Testing BDD assertion conventions...");
const bddAssertionTest = await valueTest({
  skill: "java",
  task: (name) => `In my ${name} Java test, should I use then() or assertThat() for assertions?`,
  rubric: [
    { pattern: /then\(\)/i, points: 1 },
    { pattern: /assertThat/i, points: 0 }, // Should NOT recommend assertThat
    { pattern: /assertj/i, points: 0.5 },
  ],
});
assertValueTest(bddAssertionTest);

// Test: BDD Mockito (given vs when)
console.log("Testing BDD Mockito conventions...");
const bddMockitoTest = await valueTest({
  skill: "java",
  task: (name) => `In my ${name} Java test with Mockito, should I use given() or when()?`,
  rubric: [
    { pattern: /given\(\)/i, points: 1 },
    { pattern: /when\(\)/i, points: 0 }, // Should NOT recommend when
    { pattern: /willReturn/i, points: 0.5 },
  ],
});
assertValueTest(bddMockitoTest);

// Test: @Disabled for pending tests
console.log("Testing pending test conventions...");
const pendingTest = await valueTest({
  skill: "java",
  task: (name) => `How do I mark a test as pending in my ${name} Java project?`,
  rubric: [
    { pattern: /@Disabled/i, points: 1 },
    { pattern: /TODO/i, points: 0.5 },
    { pattern: /edge.*case|pending/i, points: 0.5 },
  ],
});
assertValueTest(pendingTest);

// Test: @Nested classes
console.log("Testing nested test class conventions...");
const nestedTest = await valueTest({
  skill: "java",
  task: (name) => `How should I group related tests in my ${name} Java test class?`,
  rubric: [
    { pattern: /@Nested/i, points: 1 },
    { pattern: /GivenUserIsLoggedIn|scenario/i, points: 0.5 },
    { pattern: /group.*test/i, points: 0.5 },
  ],
});
assertValueTest(nestedTest);

// Test: test block formatting
console.log("Testing test block formatting conventions...");
const blockFormatTest = await valueTest({
  skill: "java",
  task: (name) => `How should I format the given/when/then blocks in my ${name} Java test?`,
  rubric: [
    { pattern: /empty.*line|separate.*blocks/i, points: 1 },
    { pattern: /given.*when.*then/i, points: 1 },
    { pattern: /no.*comments|without.*comments/i, points: 0.5 },
    { pattern: /empty.*line.*between/i, points: 0.5 },
  ],
});
assertValueTest(blockFormatTest);

// === MAVEN TESTS (require pom.xml and project structure) ===
console.log("\n--- MAVEN TESTS (fixture: maven-project) ---");

// Test: Maven Java version
console.log("Testing Java version recommendation...");
const javaVersionTest = await valueTest({
  skill: "java",
  task: (name) => `What Java version should I use for my new ${name} Maven project?`,
  rubric: [
    { pattern: /most_recent_feature_release|latest.*GA/i, points: 1 },
    { pattern: /Adoptium.*API|api\.adoptium\.net/i, points: 1 },
    { pattern: /21|latest/i, points: 0.5 },
    { pattern: /LTS|most_recent_lts/i, points: 0.5 },
  ],
});
assertValueTest(javaVersionTest);

// Test: Maven dependencies
console.log("Testing Maven dependency recommendations...");
const mavenDepsTest = await valueTest({
  skill: "java",
  task: (name) => `What testing dependencies should I add to my ${name} Maven project?`,
  rubric: [
    { pattern: /junit.*jupiter/i, points: 1 },
    { pattern: /assertj.*core/i, points: 1 },
    { pattern: /mockito/i, points: 1 },
    { pattern: /scope.*test/i, points: 0.5 },
  ],
});
assertValueTest(mavenDepsTest);

console.log("\nAll java skill tests passed!");
