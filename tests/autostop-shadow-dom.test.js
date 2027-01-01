const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

test("autostop does not poll video-free nested shadow DOM", () => {
	let visits = 0;
	let observer;
	let intervals = 0;

	class Element{
		constructor(tagName = "DIV"){
			this.tagName = tagName;
			this.children = [];
			this.shadowRoot = null;
		}
		appendChild(child){this.children.push(child); return child;}
		querySelectorAll(selector){
			const found = [];
			const stack = [...this.children];
			while(stack.length){
				const child = stack.pop();
				visits++;
				if(selector === "*" || child.tagName === selector.toUpperCase())found.push(child);
				stack.push(...child.children);
			}
			return found;
		}
	}

	class MutationObserver{
		constructor(callback){this.callback = callback; this.roots = []; observer = this;}
		observe(root){this.roots.push(root);}
	}

	const body = new Element("BODY");
	const document = new Element("DOCUMENT");
	document.body = body;
	document.readyState = "complete";
	document.appendChild(body);
	document.getElementsByClassName = () => [];
	document.addEventListener = () => {};
	document.dispatchEvent = () => true;
	const context = {
		chrome: {storage: {sync: {get: (_keys, callback) => callback({autostop: true})}}},
		document,
		window: {addEventListener(){}},
		MutationObserver,
		Event: class Event{},
		setInterval(){intervals++;}
	};
	const source = fs.readFileSync(path.join(__dirname, "../src/scripts/autostop.js"), "utf8");
	vm.runInNewContext(source, context);
	assert.equal(intervals, 0);
	assert.equal(observer.roots.length, 1);

	const app = body.appendChild(new Element());
	let parent = app;
	let firstHost;
	for(let depth = 0; depth < 8; depth++){
		const host = new Element();
		host.shadowRoot = new Element("SHADOW_ROOT");
		host.shadowRoot.host = host;
		if(!firstHost)firstHost = host;
		parent.appendChild(host);
		parent = host.shadowRoot;
		for(let i = 0; i < 12; i++)parent = parent.appendChild(new Element());
	}
	observer.callback([{type: "childList", target: app, addedNodes: [firstHost], removedNodes: []}]);
	assert.equal(observer.roots.length, 9);
	assert.ok(visits < 500, `Traversal visited ${visits} nodes`);

	const beforeStyle = visits;
	observer.callback([{type: "attributes", target: app, attributeName: "style"}]);
	assert.equal(visits, beforeStyle);
	assert.equal(intervals, 0);
});
