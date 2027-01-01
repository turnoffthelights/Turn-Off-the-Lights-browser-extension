// Turn Off the Lights — event-only bridge for newly attached open shadow roots.
// This MAIN-world script has no extension APIs or privileged data.
(function(){
	const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, "attachShadow");
	if(!descriptor || typeof descriptor.value !== "function")return;
	const attach = descriptor.value;
	const dispatch = EventTarget.prototype.dispatchEvent;
	const ShadowAttachedEvent = Event;
	let watching = false;
	document.addEventListener("totl-autostop-shadow-watch", () => { watching = true; }, {once: true});
	try{
		Object.defineProperty(Element.prototype, "attachShadow", {...descriptor, value: function attachShadow(init){
			const root = Reflect.apply(attach, this, [init]);
			if(watching && root.mode === "open" && this.isConnected){
				try{ Reflect.apply(dispatch, this, [new ShadowAttachedEvent("totl-autostop-shadow-attached", {bubbles: true, composed: true})]); }catch{ /* Keep the native attachShadow result. */ }
			}
			return root;
		}});
	}catch{ /* A page may protect its native prototype. */ }
})();
