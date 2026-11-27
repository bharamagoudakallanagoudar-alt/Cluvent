import test from "node:test";
import assert from "node:assert/strict";
import {
  getLoginPathForRoles,
  getPostAuthPath,
  getRoleHome,
} from "./roleRoutes.js";

test("getRoleHome - maps every supported role and falls back home", () => {
  assert.equal(getRoleHome("student"), "/student");
  assert.equal(getRoleHome("proctor"), "/proctor");
  assert.equal(getRoleHome("club_lead"), "/club");
  assert.equal(getRoleHome("admin"), "/admin");
  assert.equal(getRoleHome("unknown"), "/");
});

test("getLoginPathForRoles - picks the most specific login door", () => {
  assert.equal(getLoginPathForRoles(["admin"]), "/admin/login");
  assert.equal(getLoginPathForRoles(["club_lead"]), "/club/login");
  assert.equal(getLoginPathForRoles(["proctor"]), "/login");
  assert.equal(getLoginPathForRoles([]), "/login");
});

test("getPostAuthPath - proctor and admin land on role homes", () => {
  assert.equal(getPostAuthPath({ role: "proctor" }), "/proctor");
  assert.equal(getPostAuthPath({ role: "admin" }), "/admin");
  assert.equal(getPostAuthPath({ role: "club_lead" }), "/club");
});

test("getPostAuthPath - student profile gate and event deep link", () => {
  assert.equal(getPostAuthPath({ role: "student", profileComplete: false }), "/complete-profile");
  assert.equal(
    getPostAuthPath({ role: "student", profileComplete: true }, { eventParam: "abc 1" }),
    "/?event=abc%201"
  );
  assert.equal(getPostAuthPath({ role: "student", profileComplete: true }), "/student");
  assert.equal(getPostAuthPath(null), "/login");
});
