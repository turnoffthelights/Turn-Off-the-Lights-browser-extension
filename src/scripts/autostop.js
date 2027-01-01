//================================================
/*

Turn Off the Lights
The entire page will be fading to dark, so you can watch the video as if you were in the cinema.
Copyright (C) 2026 Stefan vd
www.stefanvd.net
www.turnoffthelights.com

This program is free software; you can redistribute it and/or
modify it under the terms of the GNU General Public License
as published by the Free Software Foundation; either version 2
of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program; if not, write to the Free Software
Foundation, Inc., 51 Franklin Street, Fifth Floor, Boston, MA  02110-1301, USA.


To view a copy of this license, visit http://creativecommons.org/licenses/GPL/2.0/

*/
//================================================

chrome.storage.sync.get(["autostop", "autostoponly", "autostopDomains", "autostopchecklistwhite", "autostopchecklistblack", "autostopred", "autostopsize", "autostopsizepixelwidth", "autostopsizepixelheight"], function(response){
	var autostop = response["autostop"];
	var autostoponly = response["autostoponly"];
	var autostopDomains = response["autostopDomains"];
	var autostopchecklistwhite = response["autostopchecklistwhite"];
	var autostopchecklistblack = response["autostopchecklistblack"];
	var autostopred = response["autostopred"];
	var autostopsize = response["autostopsize"];
	var autostopsizepixelwidth = response["autostopsizepixelwidth"];
	var autostopsizepixelheight = response["autostopsizepixelheight"];
	var observer;
	const videoStates = new Map();
	let nextVideoId = 0;
	let started = false;
	// Shadow roots cannot be reached by the document observer, so observe each open root once.
	const observedShadowRoots = new WeakSet();

	// Walk each light or shadow tree once; avoid rescanning descendants of every shadow host.
	function findAllVideos(root = document, watch = true){
		const videos = [];
		const roots = [root];

		while(roots.length){
			const current = roots.pop();
			if(!current)continue;
			if(watch && observer && current.host && !observedShadowRoots.has(current)){
				// Watch future video additions inside this shadow tree.
				observer.observe(current, {subtree: true, childList: true, attributes: true, attributeFilter: ["src", "style"]});
				observedShadowRoots.add(current);
			}

			if(current.tagName === "VIDEO")videos.push(current);
			if(current.shadowRoot)roots.push(current.shadowRoot);
			if(current.querySelectorAll){
				current.querySelectorAll("video").forEach((video) => videos.push(video));
				current.querySelectorAll("*").forEach((element) => {
					if(element.shadowRoot)roots.push(element.shadowRoot);
				});
			}
		}
		return videos;
	}

	function getBlockPosition(el){
		if(!el || typeof el.getBoundingClientRect !== "function"){
			return{x: 0, y: 0};
		}

		const rect = el.getBoundingClientRect();
		const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
		const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

		return{
			x: rect.left + scrollLeft,
			y: rect.top + scrollTop
		};
	}

	var d; var w; var h; var t; var st;
	function refreshdesign(item, myElement){
		// design panel
		if(myElement.currentStyle){
			d = myElement.currentStyle["display"]; w = myElement.currentStyle["width"]; h = myElement.currentStyle["height"]; t = myElement.currentStyle["top"];
		}else if(window.getComputedStyle){
			st = document.defaultView.getComputedStyle(myElement, null); d = st.getPropertyValue("display"); w = st.getPropertyValue("width"); h = st.getPropertyValue("height"); t = st.getPropertyValue("top");
		}
		var visposition = getBlockPosition(myElement);
		// YouTube if previous path is none, then hide it too
		var path = [];
		var current = myElement; // start from your element
		while(current && current.nodeType === 1){ // ensure it is an Element node
			path.unshift(current.nodeName);
			let adisplay;
			if(current.currentStyle){
				adisplay = current.currentStyle.display;
			}else{
				const st = window.getComputedStyle(current, null);
				adisplay = st.getPropertyValue("display");
			}
			if(adisplay === "none"){
				item.style.display = "none";
				break; // no need to keep going up
			}
			if(current.nodeName.toLowerCase() === "html")break;
			current = current.parentNode;
		}
		//---
		// YouTube video top position negative value, then minus the height
		if(parseInt(t, 10) < 0){ item.style.top = visposition.y - h + "px"; }else{ item.style.top = visposition.y + "px"; }
		item.style.left = visposition.x + "px";
		item.style.width = w;
		item.style.height = h;
		if(d == "none"){ item.style.display = "none"; }

		// refresh pointer events
		if(autostopred == true){
			if(autostopsize == true){
				let videoWidth;
				let videoHeight;
				if(myElement.currentStyle){
					videoWidth = myElement.currentStyle["width"]; videoHeight = myElement.currentStyle["height"];
				}else if(window.getComputedStyle){
					st = document.defaultView.getComputedStyle(myElement, null); videoWidth = st.getPropertyValue("width"); videoHeight = st.getPropertyValue("height");
				}
				const vw = parseFloat(videoWidth);
				const vh = parseFloat(videoHeight);

				if(autostopsizepixelwidth < vw && autostopsizepixelheight < vh){
					// regular panel
					item.style.setProperty("pointer-events", "auto", "important");
				}else{
					// click through panel
					item.style.setProperty("pointer-events", "none", "important");
				}
			}
		}
	}

	function autostopfunction(){
		if(started)return;
		started = true;
		// Observe immediately, without polling or repeatedly traversing the document.
		observer = new MutationObserver(function(mutations){
			let needsResize = false;
			let removed = false;
			for(const mutation of mutations){
				if(mutation.attributeName === "src" && mutation.target.tagName === "VIDEO"){
					const state = videoStates.get(mutation.target);
					if(state && state.src !== mutation.target.getAttribute("src")){
						state.src = mutation.target.getAttribute("src");
						state.currentSrc = "";
						blockVideo(mutation.target, state);
					}
				}
				if(mutation.type === "childList"){
					for(const node of mutation.addedNodes){
						if(node.querySelectorAll && !node.classList?.contains("stefanvdautostop")){
							findAllVideos(node).forEach(trackVideo);
						}
					}
					if(mutation.removedNodes.length)removed = true;
				}
				if(mutation.attributeName === "style" && mutation.target.className !== "stefanvdautostop")needsResize = true;
			}
			if(removed){
				for(const[video, state]of videoStates){
					if(!video.isConnected){
						video.removeEventListener("play", state.onPlay);
						video.removeEventListener("playing", state.onPlay);
						video.removeEventListener("loadstart", state.onLoad);
						state.panel.remove();
						videoStates.delete(video);
					}
				}
			}
			if(needsResize)refreshsize();
		});
		observer.observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ["src", "style"]});
		// A connected host can attach an open shadow root without a document mutation.
		document.addEventListener("totl-autostop-shadow-attached", function(event){
			const host = event.composedPath()[0];
			const root = host?.shadowRoot;
			if(host?.isConnected && root && !observedShadowRoots.has(root))findAllVideos(root).forEach(trackVideo);
		}, true);
		document.dispatchEvent(new Event("totl-autostop-shadow-watch"));
		findAllVideos(document).forEach(trackVideo);
	}

	function blockVideo(video, state){
		state.allowed = false;
		video.setAttribute("data-stopvideo", "true");
		if(!video.paused){
			video.pause();
			try{ video.currentTime = 0; }catch{ /* Live or unseekable media. */ }
		}
		state.panel.style.display = "block";
		refreshdesign(state.panel, video);
	}

	function trackVideo(selectedvideo){
		if(!selectedvideo.isConnected || videoStates.has(selectedvideo))return;
		const id = nextVideoId++;
		selectedvideo.setAttribute("data-videonum", id);
		selectedvideo.setAttribute("data-autostop-listener", "true");
		var newautostoppanel = document.createElement("div");
		newautostoppanel.setAttribute("id", "stefanvdautostoppanel" + id);
		newautostoppanel.setAttribute("data-videonum", id);
		newautostoppanel.className = "stefanvdautostop";
		if(autostopred == true){
			if(autostopsize == true){
				let videoWidth;
				let videoHeight;
				if(selectedvideo.currentStyle){
					videoWidth = selectedvideo.currentStyle["width"]; videoHeight = selectedvideo.currentStyle["height"];
				}else if(window.getComputedStyle){
					st = document.defaultView.getComputedStyle(selectedvideo, null); videoWidth = st.getPropertyValue("width"); videoHeight = st.getPropertyValue("height");
				}
				const vw = parseFloat(videoWidth);
				const vh = parseFloat(videoHeight);
				if(autostopsizepixelwidth < vw && autostopsizepixelheight < vh){
					// regular panel
					newautostoppanel.setAttribute("style", "background:rgba(165,8,0,0.88)!important;");
					newautostoppanel.style.setProperty("pointer-events", "auto", "important");
				}else{
					// click through panel
					newautostoppanel.setAttribute("style", "background:rgba(165,8,0,0.88)!important;");
					newautostoppanel.style.setProperty("pointer-events", "none", "important");
				}
			}else{
				// regular panel
				newautostoppanel.setAttribute("style", "background:rgba(165,8,0,0.88)!important;");
				newautostoppanel.style.setProperty("pointer-events", "auto", "important");
			}
		}
		refreshdesign(newautostoppanel, selectedvideo);
		const state = {panel: newautostoppanel, allowed: false, src: selectedvideo.getAttribute("src"), currentSrc: selectedvideo.currentSrc, srcObject: selectedvideo.srcObject};
		videoStates.set(selectedvideo, state);
		state.onPlay = function(){
			if(!state.allowed && selectedvideo.isConnected)blockVideo(selectedvideo, state);
		};
		// A new media resource on the same element should be blocked again; unrelated videos should not.
		state.onLoad = function(){
			const nextSource = selectedvideo.currentSrc;
			if((state.currentSrc && nextSource && state.currentSrc !== nextSource) || state.srcObject !== selectedvideo.srcObject)blockVideo(selectedvideo, state);
			state.currentSrc = nextSource;
			state.srcObject = selectedvideo.srcObject;
		};
		selectedvideo.addEventListener("play", state.onPlay);
		selectedvideo.addEventListener("playing", state.onPlay);
		selectedvideo.addEventListener("loadstart", state.onLoad);
		newautostoppanel.addEventListener("click", async function(event){
			if(event.target.id.startsWith("stefanvdautostoppanellearn"))return;
			if(!selectedvideo.isConnected)return;
			state.allowed = true;
			selectedvideo.setAttribute("data-stopvideo", "false");
			newautostoppanel.style.display = "none";
			try{ await selectedvideo.play(); }catch(e){ console.log(e); }
		}, false);
		newautostoppanel.addEventListener("contextmenu", function(e){ e.preventDefault(); }, false);
		document.body.appendChild(newautostoppanel);
		if(autostopred == true){
			var newautostoptitel = document.createElement("div");
			newautostoptitel.className = "stefanvdautostoptitel";
			newautostoptitel.innerText = chrome.i18n.getMessage("autostopenabled");
			newautostoppanel.appendChild(newautostoptitel);

			var newautostopdes = document.createElement("div");
			newautostopdes.className = "stefanvdautostopdes";
			newautostopdes.innerText = chrome.i18n.getMessage("autostopclickme");
			newautostoppanel.appendChild(newautostopdes);

			var newautostoplearn = document.createElement("div");
			newautostoplearn.setAttribute("id", "stefanvdautostoppanellearn" + id);
			newautostoplearn.className = "stefanvdautostoplearn";
			newautostoplearn.addEventListener("click", function(){
				window.open("https://www.turnoffthelights.com/support/browser-extension/what-is-the-autostop-feature/", "_blank");
			}, false);
			newautostoplearn.innerText = chrome.i18n.getMessage("autostopdetails");
			newautostoppanel.appendChild(newautostoplearn);

			var newautostopfoot = document.createElement("div");
			newautostopfoot.className = "stefanvdautostopfoot";
			newautostopfoot.innerText = chrome.i18n.getMessage("autostopblocked");
			newautostoppanel.appendChild(newautostopfoot);
		}
		blockVideo(selectedvideo, state);
	}

	function refreshsize(){
		for(const[video, state]of videoStates){
			if(video.isConnected && !state.allowed){
				state.panel.style.display = "block";
				refreshdesign(state.panel, video);
			}
		}
	}

	// Ensure autostop starts only after DOM is ready
	function safeAutostopStart(){
		if(document.readyState === "complete" || document.readyState === "interactive"){
			autostopfunction();
		}else{
			document.addEventListener("DOMContentLoaded", autostopfunction, {once: true});
		}
	}

	if(autostop == true){
		if(autostoponly == true){
			var currenturl = window.location.protocol + "//" + window.location.host;
			var currentfullurl = window.location.href;
			var stoprabbit = false;
			if(typeof autostopDomains == "string"){
				autostopDomains = JSON.parse(autostopDomains);
				var atbuf = [], domain;
				for(domain in autostopDomains)
					atbuf.push(domain);
				atbuf.sort();
				var i, l = atbuf.length;
				for(i = 0; i < l; i++){
					if(autostopchecklistwhite == true){
						if(atbuf[i].includes("*")){
							if(window.checkregdomaininside(atbuf[i], currentfullurl) == true){
								safeAutostopStart();
								return;
							}
						}else{
							if(currenturl == atbuf[i]){ safeAutostopStart(); }
						}
					}else if(autostopchecklistblack == true){
						if(atbuf[i].includes("*")){
							if(window.checkregdomaininside(atbuf[i], currentfullurl) == true){
								stoprabbit = true;
							}
						}else{
							if(currenturl == atbuf[i]){ stoprabbit = true; }
						}
					}
				}
			}
			if(autostopchecklistblack == true && stoprabbit == false){ safeAutostopStart(); }
		}else{ safeAutostopStart(); }

		window.addEventListener("resize", refreshsize, false);
		window.addEventListener("scroll", refreshsize, false);
	}
});
