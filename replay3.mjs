import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "module";
// \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __esmMin = (fn, res, err) => () => {
	if (err) throw err[0];
	try {
		return fn && (res = fn(fn = 0)), res;
	} catch (e) {
		throw err = [e], e;
	}
};
var __exportAll = (all, flags) => {
	let target = Object.setPrototypeOf({}, null);
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return flags & 2 ? target : Object.preventExtensions(target);
};
// src/dictionary/english-forms.ts
/**
* The base form of an English word, as near as its spelling shows: what the sentence translation and a definition are
* compared by (sense-fit.ts). The translation into English says "spent" or "wore", a definition "to spend (time)" or
* "to wear": without the irregular forms, the sense that fits is not found ("Il passa trois jours" was read as "to
* pass", not "to spend (time)", check of 10 Dec 2026).
*/
/** English irregular verbs: base form, past tense, past participle (several spellings joined by /). */
const IRREGULAR_VERBS = `
arise arose arisen|awake awoke awoken|be was/were been|bear bore borne/born|beat beat beaten|become became become
begin began begun|bend bent bent|bet bet bet|bid bid bid|bind bound bound|bite bit bitten|bleed bled bled|blow blew blown
break broke broken|breed bred bred|bring brought brought|build built built|burn burnt burnt|burst burst burst
buy bought bought|cast cast cast|catch caught caught|choose chose chosen|cling clung clung|come came come|cost cost cost
creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|dream dreamt dreamt
drink drank drunk|drive drove driven|dwell dwelt dwelt|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt
fight fought fought|find found found|flee fled fled|fling flung flung|fly flew flown|forbid forbade forbidden
forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got got/gotten|give gave given|go went gone
grind ground ground|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit
hold held held|hurt hurt hurt|keep kept kept|kneel knelt knelt|know knew known|lay laid laid|lead led led
lean leant leant|leap leapt leapt|learn learnt learnt|leave left left|lend lent lent|let let let|lie lay lain
light lit lit|lose lost lost|make made made|mean meant meant|meet met met|pay paid paid|put put put|quit quit quit
read read read|rid rid rid|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen
seek sought sought|sell sold sold|send sent sent|set set set|sew sewed sewn|shake shook shaken|shed shed shed
shine shone shone|shoot shot shot|show showed shown|shrink shrank shrunk|shut shut shut|sing sang sung|sink sank sunk
sit sat sat|slay slew slain|sleep slept slept|slide slid slid|sling slung slung|slit slit slit|smell smelt smelt
speak spoke spoken|speed sped sped|spell spelt spelt|spend spent spent|spill spilt spilt|spin spun spun|spit spat spat
split split split|spoil spoilt spoilt|spread spread spread|spring sprang sprung|stand stood stood|steal stole stolen
stick stuck stuck|sting stung stung|stink stank stunk|stride strode stridden|strike struck struck|string strung strung
strive strove striven|swear swore sworn|sweep swept swept|swell swelled swollen|swim swam swum|swing swung swung
take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown
thrust thrust thrust|tread trod trodden|understand understood understood|wake woke woken|wear wore worn
weave wove woven|weep wept wept|win won won|wind wound wound|withdraw withdrew withdrawn|wring wrung wrung
write wrote written`;
/** Other English words whose base form their spelling does not show. */
const OTHER_FORMS = {
	is: "be",
	are: "be",
	am: "be",
	being: "be",
	"'s": "be",
	"'re": "be",
	"'m": "be",
	has: "have",
	having: "have",
	does: "do",
	goes: "go",
	doing: "do",
	going: "go",
	dying: "die",
	lying: "lie",
	tying: "tie",
	eying: "eye",
	could: "can",
	would: "will",
	should: "shall",
	might: "may",
	clothes: "clothes",
	clothing: "clothes",
	men: "man",
	women: "woman",
	children: "child",
	feet: "foot",
	teeth: "tooth",
	mice: "mouse",
	geese: "goose",
	people: "person"
};
/** Forms read as words of their own: in a translation "ground" is far more often the noun than the past of "grind". */
const NOT_FORMS = /* @__PURE__ */ new Set([
	"ground",
	"wound",
	"bound"
]);
const IRREGULAR = (() => {
	const table = { ...OTHER_FORMS };
	for (const entry of IRREGULAR_VERBS.trim().split(/[|\n]/)) {
		const [base, ...forms] = entry.trim().split(" ");
		for (const form of forms.flatMap((f) => f.split("/"))) if (form !== base && !NOT_FORMS.has(form) && !(form in table)) table[form] = base;
	}
	return table;
})();
Object.fromEntries(Object.entries(IRREGULAR).filter(([form]) => !(form in OTHER_FORMS) || form.endsWith("ing")));
/** "stopp" → "stop"; "liv" stays (the -e taken off with -ed is matched by `sameBase`). */
const undouble = (stem) => /([b-df-hj-np-tv-z])\1$/.test(stem) && !/(?:ll|ss|ff|zz)$/.test(stem) ? stem.slice(0, -1) : stem;
/** The base form of an English word, as near as its spelling shows. */
function englishBase(word) {
	const w = word.toLowerCase();
	if (IRREGULAR[w]) return IRREGULAR[w];
	if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
	if (w.length > 4 && w.endsWith("ied")) return `${w.slice(0, -3)}y`;
	if (w.length > 5 && w.endsWith("ing")) return undouble(w.slice(0, -3));
	if (w.length > 4 && w.endsWith("ed")) return undouble(w.slice(0, -2));
	if (w.length > 4 && /(?:ch|sh|ss|x|z)es$/.test(w)) return w.slice(0, -2);
	if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
	return w;
}
/** Two base forms that are the same word: "liv" (from "lived") and "live". */
const sameBase = (a, b) => a === b || `${a}e` === b || `${b}e` === a;
// ../../../home/user/hilight/node_modules/fflate/esm/index.mjs
var esm_exports = /* @__PURE__ */ __exportAll({
	AsyncCompress: () => AsyncGzip,
	AsyncDecompress: () => AsyncDecompress,
	AsyncDeflate: () => AsyncDeflate,
	AsyncGunzip: () => AsyncGunzip,
	AsyncGzip: () => AsyncGzip,
	AsyncInflate: () => AsyncInflate,
	AsyncUnzipInflate: () => AsyncUnzipInflate,
	AsyncUnzlib: () => AsyncUnzlib,
	AsyncZipDeflate: () => AsyncZipDeflate,
	AsyncZlib: () => AsyncZlib,
	Compress: () => Gzip,
	DecodeUTF8: () => DecodeUTF8,
	Decompress: () => Decompress,
	Deflate: () => Deflate,
	EncodeUTF8: () => EncodeUTF8,
	FlateErrorCode: () => FlateErrorCode,
	Gunzip: () => Gunzip,
	Gzip: () => Gzip,
	Inflate: () => Inflate,
	Unzip: () => Unzip,
	UnzipInflate: () => UnzipInflate,
	UnzipPassThrough: () => UnzipPassThrough,
	Unzlib: () => Unzlib,
	Zip: () => Zip,
	ZipDeflate: () => ZipDeflate,
	ZipPassThrough: () => ZipPassThrough,
	Zlib: () => Zlib,
	compress: () => gzip,
	compressSync: () => gzipSync,
	decompress: () => decompress,
	decompressSync: () => decompressSync,
	deflate: () => deflate,
	deflateSync: () => deflateSync,
	gunzip: () => gunzip,
	gunzipSync: () => gunzipSync,
	gzip: () => gzip,
	gzipSync: () => gzipSync,
	inflate: () => inflate,
	inflateSync: () => inflateSync,
	strFromU8: () => strFromU8,
	strToU8: () => strToU8,
	unzip: () => unzip,
	unzipSync: () => unzipSync,
	unzlib: () => unzlib,
	unzlibSync: () => unzlibSync,
	zip: () => zip,
	zipSync: () => zipSync,
	zlib: () => zlib,
	zlibSync: () => zlibSync
});
function StrmOpt(opts, cb) {
	if (typeof opts == "function") cb = opts, opts = {};
	this.ondata = cb;
	return opts;
}
function deflate(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	return cbify(data, opts, [bDflt], function(ev) {
		return pbf(deflateSync(ev.data[0], ev.data[1]));
	}, 0, cb);
}
/**
* Compresses data with DEFLATE without any wrapper
* @param data The data to compress
* @param opts The compression options
* @returns The deflated version of the data
*/
function deflateSync(data, opts) {
	return dopt(data, opts || {}, 0, 0);
}
function inflate(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	return cbify(data, opts, [bInflt], function(ev) {
		return pbf(inflateSync(ev.data[0], gopt(ev.data[1])));
	}, 1, cb);
}
function inflateSync(data, opts) {
	return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
function gzip(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	return cbify(data, opts, [
		bDflt,
		gze,
		function() {
			return [gzipSync];
		}
	], function(ev) {
		return pbf(gzipSync(ev.data[0], ev.data[1]));
	}, 2, cb);
}
/**
* Compresses data with GZIP
* @param data The data to compress
* @param opts The compression options
* @returns The gzipped version of the data
*/
function gzipSync(data, opts) {
	if (!opts) opts = {};
	var c = crc(), l = data.length;
	c.p(data);
	var d = dopt(data, opts, gzhl(opts), 8), s = d.length;
	return gzh(d, opts), wbytes(d, s - 8, c.d()), wbytes(d, s - 4, l), d;
}
function gunzip(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	return cbify(data, opts, [
		bInflt,
		guze,
		function() {
			return [gunzipSync];
		}
	], function(ev) {
		return pbf(gunzipSync(ev.data[0], ev.data[1]));
	}, 3, cb);
}
function gunzipSync(data, opts) {
	var st = gzs(data);
	if (st + 8 > data.length) err(6, "invalid gzip data");
	return inflt(data.subarray(st, -8), { i: 2 }, opts && opts.out || new u8(gzl(data)), opts && opts.dictionary);
}
function zlib(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	return cbify(data, opts, [
		bDflt,
		zle,
		function() {
			return [zlibSync];
		}
	], function(ev) {
		return pbf(zlibSync(ev.data[0], ev.data[1]));
	}, 4, cb);
}
/**
* Compress data with Zlib
* @param data The data to compress
* @param opts The compression options
* @returns The zlib-compressed version of the data
*/
function zlibSync(data, opts) {
	if (!opts) opts = {};
	var a = adler();
	a.p(data);
	var d = dopt(data, opts, opts.dictionary ? 6 : 2, 4);
	return zlh(d, opts), wbytes(d, d.length - 4, a.d()), d;
}
function unzlib(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	return cbify(data, opts, [
		bInflt,
		zule,
		function() {
			return [unzlibSync];
		}
	], function(ev) {
		return pbf(unzlibSync(ev.data[0], gopt(ev.data[1])));
	}, 5, cb);
}
function unzlibSync(data, opts) {
	return inflt(data.subarray(zls(data, opts && opts.dictionary), -4), { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
function decompress(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	return data[0] == 31 && data[1] == 139 && data[2] == 8 ? gunzip(data, opts, cb) : (data[0] & 15) != 8 || data[0] >> 4 > 7 || (data[0] << 8 | data[1]) % 31 ? inflate(data, opts, cb) : unzlib(data, opts, cb);
}
/**
* Expands compressed GZIP, Zlib, or raw DEFLATE data, automatically detecting the format
* @param data The data to decompress
* @param opts The decompression options
* @returns The decompressed version of the data
*/
function decompressSync(data, opts) {
	return data[0] == 31 && data[1] == 139 && data[2] == 8 ? gunzipSync(data, opts) : (data[0] & 15) != 8 || data[0] >> 4 > 7 || (data[0] << 8 | data[1]) % 31 ? inflateSync(data, opts) : unzlibSync(data, opts);
}
/**
* Converts a string into a Uint8Array for use with compression/decompression methods
* @param str The string to encode
* @param latin1 Whether or not to interpret the data as Latin-1. This should
*               not need to be true unless decoding a binary string.
* @returns The string encoded in UTF-8/Latin-1 binary
*/
function strToU8(str, latin1) {
	if (latin1) {
		var ar_1 = new u8(str.length);
		for (var i = 0; i < str.length; ++i) ar_1[i] = str.charCodeAt(i);
		return ar_1;
	}
	if (te) return te.encode(str);
	var l = str.length;
	var ar = new u8(str.length + (str.length >> 1));
	var ai = 0;
	var w = function(v) {
		ar[ai++] = v;
	};
	for (var i = 0; i < l; ++i) {
		if (ai + 5 > ar.length) {
			var n = new u8(ai + 8 + (l - i << 1));
			n.set(ar);
			ar = n;
		}
		var c = str.charCodeAt(i);
		if (c < 128 || latin1) w(c);
		else if (c < 2048) w(192 | c >> 6), w(128 | c & 63);
		else if (c > 55295 && c < 57344) c = 65536 + (c & 0xffc00) | str.charCodeAt(++i) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
		else w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
	}
	return slc(ar, 0, ai);
}
/**
* Converts a Uint8Array to a string
* @param dat The data to decode to string
* @param latin1 Whether or not to interpret the data as Latin-1. This should
*               not need to be true unless encoding to binary string.
* @returns The original UTF-8/Latin-1 string
*/
function strFromU8(dat, latin1) {
	if (latin1) {
		var r = "";
		for (var i = 0; i < dat.length; i += 16384) r += String.fromCharCode.apply(null, dat.subarray(i, i + 16384));
		return r;
	} else if (td) return td.decode(dat);
	else {
		var _a = dutf8(dat), s = _a.s, r = _a.r;
		if (r.length) err(8);
		return s;
	}
}
function zip(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	var r = {};
	fltn(data, "", r, opts);
	var k = Object.keys(r);
	var lft = k.length, o = 0, tot = 0;
	var slft = lft, files = new Array(lft);
	var term = [];
	var tAll = function() {
		for (var i = 0; i < term.length; ++i) term[i]();
	};
	var cbd = function(a, b) {
		mt(function() {
			cb(a, b);
		});
	};
	mt(function() {
		cbd = cb;
	});
	var cbf = function() {
		var out = new u8(tot + 22), oe = o, cdl = tot - o;
		tot = 0;
		for (var i = 0; i < slft; ++i) {
			var f = files[i];
			try {
				var l = f.c.length;
				wzh(out, tot, f, f.f, f.u, l);
				var badd = 30 + f.f.length + exfl(f.extra);
				var loc = tot + badd;
				out.set(f.c, loc);
				wzh(out, o, f, f.f, f.u, l, tot, f.m), o += 16 + badd + (f.m ? f.m.length : 0), tot = loc + l;
			} catch (e) {
				return cbd(e, null);
			}
		}
		wzf(out, o, files.length, cdl, oe);
		cbd(null, out);
	};
	if (!lft) cbf();
	var _loop_1 = function(i) {
		var fn = k[i];
		var _a = r[fn], file = _a[0], p = _a[1];
		var c = crc(), size = file.length;
		c.p(file);
		var f = strToU8(fn), s = f.length;
		var com = p.comment, m = com && strToU8(com), ms = m && m.length;
		var exl = exfl(p.extra);
		var compression = p.level == 0 ? 0 : 8;
		var cbl = function(e, d) {
			if (e) {
				tAll();
				cbd(e, null);
			} else {
				var l = d.length;
				files[i] = mrg(p, {
					size,
					crc: c.d(),
					c: d,
					f,
					m,
					u: s != fn.length || m && com.length != ms,
					compression
				});
				o += 30 + s + exl + l;
				tot += 76 + 2 * (s + exl) + (ms || 0) + l;
				if (!--lft) cbf();
			}
		};
		if (s > 65535) cbl(err(11, 0, 1), null);
		if (!compression) cbl(null, file);
		else if (size < 16e4) try {
			cbl(null, deflateSync(file, p));
		} catch (e) {
			cbl(e, null);
		}
		else term.push(deflate(file, p, cbl));
	};
	for (var i = 0; i < slft; ++i) _loop_1(i);
	return tAll;
}
/**
* Synchronously creates a ZIP file. Prefer using `zip` for better performance
* with more than one file.
* @param data The directory structure for the ZIP archive
* @param opts The main options, merged with per-file options
* @returns The generated ZIP archive
*/
function zipSync(data, opts) {
	if (!opts) opts = {};
	var r = {};
	var files = [];
	fltn(data, "", r, opts);
	var o = 0;
	var tot = 0;
	for (var fn in r) {
		var _a = r[fn], file = _a[0], p = _a[1];
		var compression = p.level == 0 ? 0 : 8;
		var f = strToU8(fn), s = f.length;
		var com = p.comment, m = com && strToU8(com), ms = m && m.length;
		var exl = exfl(p.extra);
		if (s > 65535) err(11);
		var d = compression ? deflateSync(file, p) : file, l = d.length;
		var c = crc();
		c.p(file);
		files.push(mrg(p, {
			size: file.length,
			crc: c.d(),
			c: d,
			f,
			m,
			u: s != fn.length || m && com.length != ms,
			o,
			compression
		}));
		o += 30 + s + exl + l;
		tot += 76 + 2 * (s + exl) + (ms || 0) + l;
	}
	var out = new u8(tot + 22), oe = o, cdl = tot - o;
	for (var i = 0; i < files.length; ++i) {
		var f = files[i];
		wzh(out, f.o, f, f.f, f.u, f.c.length);
		var badd = 30 + f.f.length + exfl(f.extra);
		out.set(f.c, f.o + badd);
		wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m), o += 16 + badd + (f.m ? f.m.length : 0);
	}
	wzf(out, o, files.length, cdl, oe);
	return out;
}
function unzip(data, opts, cb) {
	if (!cb) cb = opts, opts = {};
	if (typeof cb != "function") err(7);
	var term = [];
	var tAll = function() {
		for (var i = 0; i < term.length; ++i) term[i]();
	};
	var files = {};
	var cbd = function(a, b) {
		mt(function() {
			cb(a, b);
		});
	};
	mt(function() {
		cbd = cb;
	});
	var e = data.length - 22;
	for (; b4(data, e) != 0x6054b50; --e) if (!e || data.length - e > 65558) {
		cbd(err(13, 0, 1), null);
		return tAll;
	}
	var lft = b2(data, e + 8);
	if (lft) {
		var c = lft;
		var o = b4(data, e + 16);
		var z = b4(data, e - 20) == 0x7064b50;
		if (z) {
			var ze = b4(data, e - 12);
			z = b4(data, ze) == 0x6064b50;
			if (z) {
				c = lft = b4(data, ze + 32);
				o = b4(data, ze + 48);
			}
		}
		var fltr = opts && opts.filter;
		var _loop_3 = function(i) {
			var _a = zh(data, o, z), c_1 = _a[0], sc = _a[1], su = _a[2], fn = _a[3], no = _a[4], b = slzh(data, _a[5]);
			o = no;
			var cbl = function(e, d) {
				if (e) {
					tAll();
					cbd(e, null);
				} else {
					if (d) files[fn] = d;
					if (!--lft) cbd(null, files);
				}
			};
			if (!fltr || fltr({
				name: fn,
				size: sc,
				originalSize: su,
				compression: c_1
			})) {
				if (!c_1) cbl(null, slc(data, b, b + sc));
				else if (c_1 == 8) {
					var infl = data.subarray(b, b + sc);
					if (su < 524288 || sc > .8 * su) try {
						cbl(null, inflateSync(infl, { out: new u8(su) }));
					} catch (e) {
						cbl(e, null);
					}
					else term.push(inflate(infl, { size: su }, cbl));
				} else cbl(err(14, "unknown compression type " + c_1, 1), null);
			} else cbl(null, null);
		};
		for (var i = 0; i < c; ++i) _loop_3(i);
	} else cbd(null, {});
	return tAll;
}
/**
* Synchronously decompresses a ZIP archive. Prefer using `unzip` for better
* performance with more than one file.
* @param data The raw compressed ZIP file
* @param opts The ZIP extraction options
* @returns The decompressed files
*/
function unzipSync(data, opts) {
	var files = {};
	var e = data.length - 22;
	for (; b4(data, e) != 0x6054b50; --e) if (!e || data.length - e > 65558) err(13);
	var c = b2(data, e + 8);
	if (!c) return {};
	var o = b4(data, e + 16);
	var z = b4(data, e - 20) == 0x7064b50;
	if (z) {
		var ze = b4(data, e - 12);
		z = b4(data, ze) == 0x6064b50;
		if (z) {
			c = b4(data, ze + 32);
			o = b4(data, ze + 48);
		}
	}
	var fltr = opts && opts.filter;
	for (var i = 0; i < c; ++i) {
		var _a = zh(data, o, z), c_2 = _a[0], sc = _a[1], su = _a[2], fn = _a[3], no = _a[4], b = slzh(data, _a[5]);
		o = no;
		if (!fltr || fltr({
			name: fn,
			size: sc,
			originalSize: su,
			compression: c_2
		})) {
			if (!c_2) files[fn] = slc(data, b, b + sc);
			else if (c_2 == 8) files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
			else err(14, "unknown compression type " + c_2);
		}
	}
	return files;
}
var require, _a, Worker, isMarkedAsUntransferable, workerAdd, wk, u8, u16, i32, fleb, fdeb, clim, freb, fl, revfl, _b, fd, revfd, rev, i, x, hMap, flt, fdt, flm, flrm, fdm, fdrm, max, bits, bits16, shft, slc, FlateErrorCode, ec, err, inflt, wbits, wbits16, hTree, ln, lc, clen, wfblk, wblk, deo, et, dflt, crct, crc, adler, dopt, mrg, wcln, ch, cbfs, wrkr, bInflt, bDflt, gze, guze, zle, zule, pbf, gopt, cbify, astrm, astrmify, b2, b4, b8, wbytes, gzh, gzs, gzl, gzhl, zlh, zls, Deflate, AsyncDeflate, Inflate, AsyncInflate, Gzip, AsyncGzip, Gunzip, AsyncGunzip, Zlib, AsyncZlib, Unzlib, AsyncUnzlib, Decompress, AsyncDecompress, fltn, te, td, tds, dutf8, DecodeUTF8, EncodeUTF8, dbf, slzh, zh, z64hs, exfl, wzh, wzf, ZipPassThrough, ZipDeflate, AsyncZipDeflate, Zip, UnzipPassThrough, UnzipInflate, AsyncUnzipInflate, Unzip, mt;
var init_esm = __esmMin((() => {
	require = createRequire("/");
	workerAdd = ";var __w=require('worker_threads');__w.parentPort.on('message',function(m){onmessage({data:m})}),postMessage=function(m,t){__w.parentPort.postMessage(m,t)},close=process.exit;self=global";
	try {
		_a = require("worker_threads"), Worker = _a.Worker, isMarkedAsUntransferable = _a.isMarkedAsUntransferable;
	} catch (e) {}
	wk = Worker ? function(c, _, msg, transfer, cb) {
		var done = false;
		var w = new Worker(c + workerAdd, { eval: true }).on("error", function(e) {
			return cb(e, null);
		}).on("message", function(m) {
			return cb(null, m);
		}).on("exit", function(c) {
			if (c && !done) cb(/* @__PURE__ */ new Error("exited with code " + c), null);
		});
		if (isMarkedAsUntransferable) transfer = transfer.filter(function(t) {
			return !isMarkedAsUntransferable(t);
		});
		w.postMessage(msg, transfer);
		w.terminate = function() {
			done = true;
			return Worker.prototype.terminate.call(w);
		};
		return w;
	} : function(_, __, ___, ____, cb) {
		setImmediate(function() {
			return cb(/* @__PURE__ */ new Error("async operations unsupported - update to Node 12+ (or Node 10-11 with the --experimental-worker CLI flag)"), null);
		});
		var NOP = function() {};
		return {
			terminate: NOP,
			postMessage: NOP
		};
	};
	u8 = Uint8Array;
	u16 = Uint16Array;
	i32 = Int32Array;
	fleb = new u8([
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		1,
		1,
		1,
		1,
		2,
		2,
		2,
		2,
		3,
		3,
		3,
		3,
		4,
		4,
		4,
		4,
		5,
		5,
		5,
		5,
		0,
		0,
		0,
		0
	]);
	fdeb = new u8([
		0,
		0,
		0,
		0,
		1,
		1,
		2,
		2,
		3,
		3,
		4,
		4,
		5,
		5,
		6,
		6,
		7,
		7,
		8,
		8,
		9,
		9,
		10,
		10,
		11,
		11,
		12,
		12,
		13,
		13,
		0,
		0
	]);
	clim = new u8([
		16,
		17,
		18,
		0,
		8,
		7,
		9,
		6,
		10,
		5,
		11,
		4,
		12,
		3,
		13,
		2,
		14,
		1,
		15
	]);
	freb = function(eb, start) {
		var b = new u16(31);
		for (var i = 0; i < 31; ++i) b[i] = start += 1 << eb[i - 1];
		var r = new i32(b[30]);
		for (var i = 1; i < 30; ++i) for (var j = b[i]; j < b[i + 1]; ++j) r[j] = j - b[i] << 5 | i;
		return {
			b,
			r
		};
	};
	_a = freb(fleb, 2);
	fl = _a.b;
	revfl = _a.r;
	fl[28] = 258, revfl[258] = 28;
	_b = freb(fdeb, 0);
	fd = _b.b;
	revfd = _b.r;
	rev = new u16(32768);
	for (i = 0; i < 32768; ++i) {
		x = (i & 43690) >> 1 | (i & 21845) << 1;
		x = (x & 52428) >> 2 | (x & 13107) << 2;
		x = (x & 61680) >> 4 | (x & 3855) << 4;
		rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
	}
	hMap = (function(cd, mb, r) {
		var s = cd.length;
		var i = 0;
		var l = new u16(mb);
		for (; i < s; ++i) if (cd[i]) ++l[cd[i] - 1];
		var le = new u16(mb);
		for (i = 1; i < mb; ++i) le[i] = le[i - 1] + l[i - 1] << 1;
		var co;
		if (r) {
			co = new u16(1 << mb);
			var rvb = 15 - mb;
			for (i = 0; i < s; ++i) if (cd[i]) {
				var sv = i << 4 | cd[i];
				var r_1 = mb - cd[i];
				var v = le[cd[i] - 1]++ << r_1;
				for (var m = v | (1 << r_1) - 1; v <= m; ++v) co[rev[v] >> rvb] = sv;
			}
		} else {
			co = new u16(s);
			for (i = 0; i < s; ++i) if (cd[i]) co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
		}
		return co;
	});
	flt = new u8(288);
	for (i = 0; i < 144; ++i) flt[i] = 8;
	for (i = 144; i < 256; ++i) flt[i] = 9;
	for (i = 256; i < 280; ++i) flt[i] = 7;
	for (i = 280; i < 288; ++i) flt[i] = 8;
	fdt = new u8(32);
	for (i = 0; i < 32; ++i) fdt[i] = 5;
	flm = /*#__PURE__*/ hMap(flt, 9, 0);
	flrm = /*#__PURE__*/ hMap(flt, 9, 1);
	fdm = /*#__PURE__*/ hMap(fdt, 5, 0);
	fdrm = /*#__PURE__*/ hMap(fdt, 5, 1);
	max = function(a) {
		var m = a[0];
		for (var i = 1; i < a.length; ++i) if (a[i] > m) m = a[i];
		return m;
	};
	bits = function(d, p, m) {
		var o = p / 8 | 0;
		return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
	};
	bits16 = function(d, p) {
		var o = p / 8 | 0;
		return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
	};
	shft = function(p) {
		return (p + 7) / 8 | 0;
	};
	slc = function(v, s, e) {
		if (s == null || s < 0) s = 0;
		if (e == null || e > v.length) e = v.length;
		return new u8(v.subarray(s, e));
	};
	FlateErrorCode = {
		UnexpectedEOF: 0,
		InvalidBlockType: 1,
		InvalidLengthLiteral: 2,
		InvalidDistance: 3,
		StreamFinished: 4,
		NoStreamHandler: 5,
		InvalidHeader: 6,
		NoCallback: 7,
		InvalidUTF8: 8,
		ExtraFieldTooLong: 9,
		InvalidDate: 10,
		FilenameTooLong: 11,
		StreamFinishing: 12,
		InvalidZipData: 13,
		UnknownCompressionMethod: 14
	};
	ec = [
		"unexpected EOF",
		"invalid block type",
		"invalid length/literal",
		"invalid distance",
		"stream finished",
		"no stream handler",
		,
		"no callback",
		"invalid UTF-8 data",
		"extra field too long",
		"date not in range 1980-2099",
		"filename too long",
		"stream finishing",
		"invalid zip data"
	];
	err = function(ind, msg, nt) {
		var e = new Error(msg || ec[ind]);
		e.code = ind;
		if (Error.captureStackTrace) Error.captureStackTrace(e, err);
		if (!nt) throw e;
		return e;
	};
	inflt = function(dat, st, buf, dict) {
		var sl = dat.length, dl = dict ? dict.length : 0;
		if (!sl || st.f && !st.l) return buf || new u8(0);
		var noBuf = !buf;
		var resize = noBuf || st.i != 2;
		var noSt = st.i;
		if (noBuf) buf = new u8(sl * 3);
		var cbuf = function(l) {
			var bl = buf.length;
			if (l > bl) {
				var nbuf = new u8(Math.max(bl * 2, l));
				nbuf.set(buf);
				buf = nbuf;
			}
		};
		var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
		var tbts = sl * 8;
		do {
			if (!lm) {
				final = bits(dat, pos, 1);
				var type = bits(dat, pos + 1, 3);
				pos += 3;
				if (!type) {
					var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
					if (t > sl) {
						if (noSt) err(0);
						break;
					}
					if (resize) cbuf(bt + l);
					buf.set(dat.subarray(s, t), bt);
					st.b = bt += l, st.p = pos = t * 8, st.f = final;
					continue;
				} else if (type == 1) lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
				else if (type == 2) {
					var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
					var tl = hLit + bits(dat, pos + 5, 31) + 1;
					pos += 14;
					var ldt = new u8(tl);
					var clt = new u8(19);
					for (var i = 0; i < hcLen; ++i) clt[clim[i]] = bits(dat, pos + i * 3, 7);
					pos += hcLen * 3;
					var clb = max(clt), clbmsk = (1 << clb) - 1;
					var clm = hMap(clt, clb, 1);
					for (var i = 0; i < tl;) {
						var r = clm[bits(dat, pos, clbmsk)];
						pos += r & 15;
						var s = r >> 4;
						if (s < 16) ldt[i++] = s;
						else {
							var c = 0, n = 0;
							if (s == 16) n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
							else if (s == 17) n = 3 + bits(dat, pos, 7), pos += 3;
							else if (s == 18) n = 11 + bits(dat, pos, 127), pos += 7;
							while (n--) ldt[i++] = c;
						}
					}
					var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
					lbt = max(lt);
					dbt = max(dt);
					lm = hMap(lt, lbt, 1);
					dm = hMap(dt, dbt, 1);
				} else err(1);
				if (pos > tbts) {
					if (noSt) err(0);
					break;
				}
			}
			if (resize) cbuf(bt + 131072);
			var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
			var lpos = pos;
			for (;; lpos = pos) {
				var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
				pos += c & 15;
				if (pos > tbts) {
					if (noSt) err(0);
					break;
				}
				if (!c) err(2);
				if (sym < 256) buf[bt++] = sym;
				else if (sym == 256) {
					lpos = pos, lm = null;
					break;
				} else {
					var add = sym - 254;
					if (sym > 264) {
						var i = sym - 257, b = fleb[i];
						add = bits(dat, pos, (1 << b) - 1) + fl[i];
						pos += b;
					}
					var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
					if (!d) err(3);
					pos += d & 15;
					var dt = fd[dsym];
					if (dsym > 3) {
						var b = fdeb[dsym];
						dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
					}
					if (pos > tbts) {
						if (noSt) err(0);
						break;
					}
					if (resize) cbuf(bt + 131072);
					var end = bt + add;
					if (bt < dt) {
						var shift = dl - dt, dend = Math.min(dt, end);
						if (shift + bt < 0) err(3);
						for (; bt < dend; ++bt) buf[bt] = dict[shift + bt];
					}
					for (; bt < end; ++bt) buf[bt] = buf[bt - dt];
				}
			}
			st.l = lm, st.p = lpos, st.b = bt, st.f = final;
			if (lm) final = 1, st.m = lbt, st.d = dm, st.n = dbt;
		} while (!final);
		return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
	};
	wbits = function(d, p, v) {
		v <<= p & 7;
		var o = p / 8 | 0;
		d[o] |= v;
		d[o + 1] |= v >> 8;
	};
	wbits16 = function(d, p, v) {
		v <<= p & 7;
		var o = p / 8 | 0;
		d[o] |= v;
		d[o + 1] |= v >> 8;
		d[o + 2] |= v >> 16;
	};
	hTree = function(d, mb) {
		var t = [];
		for (var i = 0; i < d.length; ++i) if (d[i]) t.push({
			s: i,
			f: d[i]
		});
		var s = t.length;
		var t2 = t.slice();
		if (!s) return {
			t: et,
			l: 0
		};
		if (s == 1) {
			var v = new u8(t[0].s + 1);
			v[t[0].s] = 1;
			return {
				t: v,
				l: 1
			};
		}
		t.sort(function(a, b) {
			return a.f - b.f;
		});
		t.push({
			s: -1,
			f: 25001
		});
		var l = t[0], r = t[1], i0 = 0, i1 = 1, i2 = 2;
		t[0] = {
			s: -1,
			f: l.f + r.f,
			l,
			r
		};
		while (i1 != s - 1) {
			l = t[t[i0].f < t[i2].f ? i0++ : i2++];
			r = t[i0 != i1 && t[i0].f < t[i2].f ? i0++ : i2++];
			t[i1++] = {
				s: -1,
				f: l.f + r.f,
				l,
				r
			};
		}
		var maxSym = t2[0].s;
		for (var i = 1; i < s; ++i) if (t2[i].s > maxSym) maxSym = t2[i].s;
		var tr = new u16(maxSym + 1);
		var mbt = ln(t[i1 - 1], tr, 0);
		if (mbt > mb) {
			var i = 0, dt = 0;
			var lft = mbt - mb, cst = 1 << lft;
			t2.sort(function(a, b) {
				return tr[b.s] - tr[a.s] || a.f - b.f;
			});
			for (; i < s; ++i) {
				var i2_1 = t2[i].s;
				if (tr[i2_1] > mb) {
					dt += cst - (1 << mbt - tr[i2_1]);
					tr[i2_1] = mb;
				} else break;
			}
			dt >>= lft;
			while (dt > 0) {
				var i2_2 = t2[i].s;
				if (tr[i2_2] < mb) dt -= 1 << mb - tr[i2_2]++ - 1;
				else ++i;
			}
			for (; i >= 0 && dt; --i) {
				var i2_3 = t2[i].s;
				if (tr[i2_3] == mb) {
					--tr[i2_3];
					++dt;
				}
			}
			mbt = mb;
		}
		return {
			t: new u8(tr),
			l: mbt
		};
	};
	ln = function(n, l, d) {
		return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
	};
	lc = function(c) {
		var s = c.length;
		while (s && !c[--s]);
		var cl = new u16(++s);
		var cli = 0, cln = c[0], cls = 1;
		var w = function(v) {
			cl[cli++] = v;
		};
		for (var i = 1; i <= s; ++i) if (c[i] == cln && i != s) ++cls;
		else {
			if (!cln && cls > 2) {
				for (; cls > 138; cls -= 138) w(32754);
				if (cls > 2) {
					w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
					cls = 0;
				}
			} else if (cls > 3) {
				w(cln), --cls;
				for (; cls > 6; cls -= 6) w(8304);
				if (cls > 2) w(cls - 3 << 5 | 8208), cls = 0;
			}
			while (cls--) w(cln);
			cls = 1;
			cln = c[i];
		}
		return {
			c: cl.subarray(0, cli),
			n: s
		};
	};
	clen = function(cf, cl) {
		var l = 0;
		for (var i = 0; i < cl.length; ++i) l += cf[i] * cl[i];
		return l;
	};
	wfblk = function(out, pos, dat) {
		var s = dat.length;
		var o = shft(pos + 2);
		out[o] = s & 255;
		out[o + 1] = s >> 8;
		out[o + 2] = out[o] ^ 255;
		out[o + 3] = out[o + 1] ^ 255;
		for (var i = 0; i < s; ++i) out[o + i + 4] = dat[i];
		return (o + 4 + s) * 8;
	};
	wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
		wbits(out, p++, final);
		++lf[256];
		var _a = hTree(lf, 15), dlt = _a.t, mlb = _a.l;
		var _b = hTree(df, 15), ddt = _b.t, mdb = _b.l;
		var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
		var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
		var lcfreq = new u16(19);
		for (var i = 0; i < lclt.length; ++i) ++lcfreq[lclt[i] & 31];
		for (var i = 0; i < lcdt.length; ++i) ++lcfreq[lcdt[i] & 31];
		var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
		var nlcc = 19;
		for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc);
		var flen = bl + 5 << 3;
		var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
		var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
		if (bs >= 0 && flen <= ftlen && flen <= dtlen) return wfblk(out, p, dat.subarray(bs, bs + bl));
		var lm, ll, dm, dl;
		wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
		if (dtlen < ftlen) {
			lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
			var llm = hMap(lct, mlcb, 0);
			wbits(out, p, nlc - 257);
			wbits(out, p + 5, ndc - 1);
			wbits(out, p + 10, nlcc - 4);
			p += 14;
			for (var i = 0; i < nlcc; ++i) wbits(out, p + 3 * i, lct[clim[i]]);
			p += 3 * nlcc;
			var lcts = [lclt, lcdt];
			for (var it = 0; it < 2; ++it) {
				var clct = lcts[it];
				for (var i = 0; i < clct.length; ++i) {
					var len = clct[i] & 31;
					wbits(out, p, llm[len]), p += lct[len];
					if (len > 15) wbits(out, p, clct[i] >> 5 & 127), p += clct[i] >> 12;
				}
			}
		} else lm = flm, ll = flt, dm = fdm, dl = fdt;
		for (var i = 0; i < li; ++i) {
			var sym = syms[i];
			if (sym > 255) {
				var len = sym >> 18 & 31;
				wbits16(out, p, lm[len + 257]), p += ll[len + 257];
				if (len > 7) wbits(out, p, sym >> 23 & 31), p += fleb[len];
				var dst = sym & 31;
				wbits16(out, p, dm[dst]), p += dl[dst];
				if (dst > 3) wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
			} else wbits16(out, p, lm[sym]), p += ll[sym];
		}
		wbits16(out, p, lm[256]);
		return p + ll[256];
	};
	deo = /*#__PURE__*/ new i32([
		65540,
		131080,
		131088,
		131104,
		262176,
		1048704,
		1048832,
		2114560,
		2117632
	]);
	et = /*#__PURE__*/ new u8(0);
	dflt = function(dat, lvl, plvl, pre, post, st) {
		var s = st.z || dat.length;
		var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
		var w = o.subarray(pre, o.length - post);
		var lst = st.l;
		var pos = (st.r || 0) & 7;
		if (lvl) {
			if (pos) w[0] = st.r >> 3;
			var opt = deo[lvl - 1];
			var n = opt >> 13, c = opt & 8191;
			var msk_1 = (1 << plvl) - 1;
			var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
			var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
			var hsh = function(i) {
				return (dat[i] ^ dat[i + 1] << bs1_1 ^ dat[i + 2] << bs2_1) & msk_1;
			};
			var syms = new i32(25e3);
			var lf = new u16(288), df = new u16(32);
			var lc_1 = 0, eb = 0, i = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
			for (; i + 2 < s; ++i) {
				var hv = hsh(i);
				var imod = i & 32767, pimod = head[hv];
				prev[imod] = pimod;
				head[hv] = imod;
				if (wi <= i) {
					var rem = s - i;
					if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
						pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i - bs, pos);
						li = lc_1 = eb = 0, bs = i;
						for (var j = 0; j < 286; ++j) lf[j] = 0;
						for (var j = 0; j < 30; ++j) df[j] = 0;
					}
					var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
					if (rem > 2 && hv == hsh(i - dif)) {
						var maxn = Math.min(n, rem) - 1;
						var maxd = Math.min(32767, i);
						var ml = Math.min(258, rem);
						while (dif <= maxd && --ch_1 && imod != pimod) {
							if (dat[i + l] == dat[i + l - dif]) {
								var nl = 0;
								for (; nl < ml && dat[i + nl] == dat[i + nl - dif]; ++nl);
								if (nl > l) {
									l = nl, d = dif;
									if (nl > maxn) break;
									var mmd = Math.min(dif, nl - 2);
									var md = 0;
									for (var j = 0; j < mmd; ++j) {
										var ti = i - dif + j & 32767;
										var cd = ti - prev[ti] & 32767;
										if (cd > md) md = cd, pimod = ti;
									}
								}
							}
							imod = pimod, pimod = prev[imod];
							dif += imod - pimod & 32767;
						}
					}
					if (d) {
						syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
						var lin = revfl[l] & 31, din = revfd[d] & 31;
						eb += fleb[lin] + fdeb[din];
						++lf[257 + lin];
						++df[din];
						wi = i + l;
						++lc_1;
					} else {
						syms[li++] = dat[i];
						++lf[dat[i]];
					}
				}
			}
			for (i = Math.max(i, wi); i < s; ++i) {
				syms[li++] = dat[i];
				++lf[dat[i]];
			}
			pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i - bs, pos);
			if (!lst) {
				st.r = pos & 7 | w[pos / 8 | 0] << 3;
				pos -= 7;
				st.h = head, st.p = prev, st.i = i, st.w = wi;
			}
		} else {
			for (var i = st.w || 0; i < s + lst; i += 65535) {
				var e = i + 65535;
				if (e >= s) {
					w[pos / 8 | 0] = lst;
					e = s;
				}
				pos = wfblk(w, pos + 1, dat.subarray(i, e));
			}
			st.i = s;
		}
		return slc(o, 0, pre + shft(pos) + post);
	};
	crct = /*#__PURE__*/ (function() {
		var t = /* @__PURE__ */ new Int32Array(256);
		for (var i = 0; i < 256; ++i) {
			var c = i, k = 9;
			while (--k) c = (c & 1 && -306674912) ^ c >>> 1;
			t[i] = c;
		}
		return t;
	})();
	crc = function() {
		var c = -1;
		return {
			p: function(d) {
				var cr = c;
				for (var i = 0; i < d.length; ++i) cr = crct[cr & 255 ^ d[i]] ^ cr >>> 8;
				c = cr;
			},
			d: function() {
				return ~c;
			}
		};
	};
	adler = function() {
		var a = 1, b = 0;
		return {
			p: function(d) {
				var n = a, m = b;
				var l = d.length | 0;
				for (var i = 0; i != l;) {
					var e = Math.min(i + 2655, l);
					for (; i < e; ++i) m += n += d[i];
					n = (n & 65535) + 15 * (n >> 16), m = (m & 65535) + 15 * (m >> 16);
				}
				a = n, b = m;
			},
			d: function() {
				a %= 65521, b %= 65521;
				return (a & 255) << 24 | (a & 65280) << 8 | (b & 255) << 8 | b >> 8;
			}
		};
	};
	dopt = function(dat, opt, pre, post, st) {
		if (!st) {
			st = { l: 1 };
			if (opt.dictionary) {
				var dict = opt.dictionary.subarray(-32768);
				var newDat = new u8(dict.length + dat.length);
				newDat.set(dict);
				newDat.set(dat, dict.length);
				dat = newDat;
				st.w = dict.length;
			}
		}
		return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
	};
	mrg = function(a, b) {
		var o = {};
		for (var k in a) o[k] = a[k];
		for (var k in b) o[k] = b[k];
		return o;
	};
	wcln = function(fn, fnStr, td) {
		var dt = fn();
		var st = fn.toString();
		var ks = st.slice(st.indexOf("[") + 1, st.lastIndexOf("]")).replace(/\s+/g, "").split(",");
		for (var i = 0; i < dt.length; ++i) {
			var v = dt[i], k = ks[i];
			if (typeof v == "function") {
				fnStr += ";" + k + "=";
				var st_1 = v.toString();
				if (v.prototype) {
					if (st_1.indexOf("[native code]") != -1) {
						var spInd = st_1.indexOf(" ", 8) + 1;
						fnStr += st_1.slice(spInd, st_1.indexOf("(", spInd));
					} else {
						fnStr += st_1;
						for (var t in v.prototype) fnStr += ";" + k + ".prototype." + t + "=" + v.prototype[t].toString();
					}
				} else fnStr += st_1;
			} else td[k] = v;
		}
		return fnStr;
	};
	ch = [];
	cbfs = function(v) {
		var tl = [];
		for (var k in v) if (v[k].buffer) tl.push((v[k] = new v[k].constructor(v[k])).buffer);
		return tl;
	};
	wrkr = function(fns, init, id, cb) {
		if (!ch[id]) {
			var fnStr = "", td_1 = {}, m = fns.length - 1;
			for (var i = 0; i < m; ++i) fnStr = wcln(fns[i], fnStr, td_1);
			ch[id] = {
				c: wcln(fns[m], fnStr, td_1),
				e: td_1
			};
		}
		var td = mrg({}, ch[id].e);
		return wk(ch[id].c + ";onmessage=function(e){for(var k in e.data)self[k]=e.data[k];onmessage=" + init.toString() + "}", id, td, cbfs(td), cb);
	};
	bInflt = function() {
		return [
			u8,
			u16,
			i32,
			fleb,
			fdeb,
			clim,
			fl,
			fd,
			flrm,
			fdrm,
			rev,
			ec,
			hMap,
			max,
			bits,
			bits16,
			shft,
			slc,
			err,
			inflt,
			inflateSync,
			pbf,
			gopt
		];
	};
	bDflt = function() {
		return [
			u8,
			u16,
			i32,
			fleb,
			fdeb,
			clim,
			revfl,
			revfd,
			flm,
			flt,
			fdm,
			fdt,
			rev,
			deo,
			et,
			hMap,
			wbits,
			wbits16,
			hTree,
			ln,
			lc,
			clen,
			wfblk,
			wblk,
			shft,
			slc,
			dflt,
			dopt,
			deflateSync,
			pbf
		];
	};
	gze = function() {
		return [
			gzh,
			gzhl,
			wbytes,
			crc,
			crct
		];
	};
	guze = function() {
		return [gzs, gzl];
	};
	zle = function() {
		return [
			zlh,
			wbytes,
			adler
		];
	};
	zule = function() {
		return [zls];
	};
	pbf = function(msg) {
		return postMessage(msg, [msg.buffer]);
	};
	gopt = function(o) {
		return o && {
			out: o.size && new u8(o.size),
			dictionary: o.dictionary
		};
	};
	cbify = function(dat, opts, fns, init, id, cb) {
		var w = wrkr(fns, init, id, function(err, dat) {
			w.terminate();
			cb(err, dat);
		});
		w.postMessage([dat, opts], opts.consume ? [dat.buffer] : []);
		return function() {
			w.terminate();
		};
	};
	astrm = function(strm) {
		strm.ondata = function(dat, final) {
			return postMessage([dat, final], [dat.buffer]);
		};
		return function(ev) {
			if (ev.data[0]) {
				strm.push(ev.data[0], ev.data[1]);
				postMessage([ev.data[0].length]);
			} else strm.flush(ev.data[1]);
		};
	};
	astrmify = function(fns, strm, opts, init, id, flush, ext) {
		var t;
		var w = wrkr(fns, init, id, function(err, dat) {
			if (err) w.terminate(), strm.ondata.call(strm, err);
			else if (!Array.isArray(dat)) ext(dat);
			else if (dat.length == 1) {
				strm.queuedSize -= dat[0];
				if (strm.ondrain) strm.ondrain(dat[0]);
			} else {
				if (dat[1]) w.terminate();
				strm.ondata.call(strm, err, dat[0], dat[1]);
			}
		});
		w.postMessage(opts);
		strm.queuedSize = 0;
		strm.push = function(d, f) {
			if (!strm.ondata) err(5);
			if (t) strm.ondata(err(4, 0, 1), null, !!f);
			strm.queuedSize += d.length;
			w.postMessage([d, t = f], d.buffer instanceof ArrayBuffer ? [d.buffer] : []);
		};
		strm.terminate = function() {
			w.terminate();
		};
		if (flush) strm.flush = function(sync) {
			w.postMessage([0, sync]);
		};
	};
	b2 = function(d, b) {
		return d[b] | d[b + 1] << 8;
	};
	b4 = function(d, b) {
		return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
	};
	b8 = function(d, b) {
		return b4(d, b) + b4(d, b + 4) * 4294967296;
	};
	wbytes = function(d, b, v) {
		for (; v; ++b) d[b] = v, v >>>= 8;
	};
	gzh = function(c, o) {
		var fn = o.filename;
		c[0] = 31, c[1] = 139, c[2] = 8, c[8] = o.level < 2 ? 4 : o.level == 9 ? 2 : 0, c[9] = 3;
		if (o.mtime != 0) wbytes(c, 4, Math.floor(new Date(o.mtime || Date.now()) / 1e3));
		if (fn) {
			c[3] = 8;
			for (var i = 0; i <= fn.length; ++i) c[i + 10] = fn.charCodeAt(i);
		}
	};
	gzs = function(d) {
		if (d[0] != 31 || d[1] != 139 || d[2] != 8) err(6, "invalid gzip data");
		var flg = d[3];
		var st = 10;
		if (flg & 4) st += (d[10] | d[11] << 8) + 2;
		for (var zs = (flg >> 3 & 1) + (flg >> 4 & 1); zs > 0; zs -= !d[st++]);
		return st + (flg & 2);
	};
	gzl = function(d) {
		var l = d.length;
		return (d[l - 4] | d[l - 3] << 8 | d[l - 2] << 16 | d[l - 1] << 24) >>> 0;
	};
	gzhl = function(o) {
		return 10 + (o.filename ? o.filename.length + 1 : 0);
	};
	zlh = function(c, o) {
		var lv = o.level, fl = lv == 0 ? 0 : lv < 6 ? 1 : lv == 9 ? 3 : 2;
		c[0] = 120, c[1] = fl << 6 | (o.dictionary && 32);
		c[1] |= 31 - (c[0] << 8 | c[1]) % 31;
		if (o.dictionary) {
			var h = adler();
			h.p(o.dictionary);
			wbytes(c, 2, h.d());
		}
	};
	zls = function(d, dict) {
		if ((d[0] & 15) != 8 || d[0] >> 4 > 7 || (d[0] << 8 | d[1]) % 31) err(6, "invalid zlib data");
		if ((d[1] >> 5 & 1) == +!dict) err(6, "invalid zlib data: " + (d[1] & 32 ? "need" : "unexpected") + " dictionary");
		return (d[1] >> 3 & 4) + 2;
	};
	Deflate = /* @__PURE__ */ function() {
		function Deflate(opts, cb) {
			if (typeof opts == "function") cb = opts, opts = {};
			this.ondata = cb;
			this.o = opts || {};
			this.s = {
				l: 0,
				i: 32768,
				w: 32768,
				z: 32768
			};
			this.b = new u8(98304);
			if (this.o.dictionary) {
				var dict = this.o.dictionary.subarray(-32768);
				this.b.set(dict, 32768 - dict.length);
				this.s.i = 32768 - dict.length;
			}
		}
		Deflate.prototype.p = function(c, f) {
			this.ondata(dopt(c, this.o, 0, 0, this.s), f);
		};
		/**
		* Pushes a chunk to be deflated
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		Deflate.prototype.push = function(chunk, final) {
			if (!this.ondata) err(5);
			if (this.s.l) err(4);
			var endLen = chunk.length + this.s.z;
			if (endLen > this.b.length) {
				if (endLen > 2 * this.b.length - 32768) {
					var newBuf = new u8(endLen & -32768);
					newBuf.set(this.b.subarray(0, this.s.z));
					this.b = newBuf;
				}
				var split = this.b.length - this.s.z;
				this.b.set(chunk.subarray(0, split), this.s.z);
				this.s.z = this.b.length;
				this.p(this.b, false);
				this.b.set(this.b.subarray(-32768));
				this.b.set(chunk.subarray(split), 32768);
				this.s.z = chunk.length - split + 32768;
				this.s.i = 32766, this.s.w = 32768;
			} else {
				this.b.set(chunk, this.s.z);
				this.s.z += chunk.length;
			}
			this.s.l = final & 1;
			if (this.s.z > this.s.w + 8191 || final) {
				this.p(this.b, final || false);
				this.s.w = this.s.i, this.s.i -= 2;
			}
			if (final) {
				this.s = this.o = {};
				this.b = et;
			}
		};
		/**
		* Flushes buffered uncompressed data. Useful to immediately retrieve the
		* deflated output for small inputs.
		* @param sync Whether to flush to a byte boundary. A sync flush takes 4-5
		*             extra bytes, but guarantees all pushed data is immediately
		*             decompressible. A separate DEFLATE stream may be concatenated
		*             with the current output after a sync flush.
		*/
		Deflate.prototype.flush = function(sync) {
			if (!this.ondata) err(5);
			if (this.s.l) err(4);
			this.p(this.b, false);
			this.s.w = this.s.i, this.s.i -= 2;
			if (sync) {
				var c = new u8(6);
				c[0] = this.s.r >> 3;
				var ep = wfblk(c, this.s.r, et);
				this.s.r = 0;
				this.ondata(c.subarray(0, ep >> 3), false);
			}
		};
		return Deflate;
	}();
	AsyncDeflate = /* @__PURE__ */ function() {
		function AsyncDeflate(opts, cb) {
			astrmify([bDflt, function() {
				return [astrm, Deflate];
			}], this, StrmOpt.call(this, opts, cb), function(ev) {
				onmessage = astrm(new Deflate(ev.data));
			}, 6, 1);
		}
		return AsyncDeflate;
	}();
	Inflate = /* @__PURE__ */ function() {
		function Inflate(opts, cb) {
			if (typeof opts == "function") cb = opts, opts = {};
			this.ondata = cb;
			var dict = opts && opts.dictionary && opts.dictionary.subarray(-32768);
			this.s = {
				i: 0,
				b: dict ? dict.length : 0
			};
			this.o = new u8(32768);
			this.p = new u8(0);
			if (dict) this.o.set(dict);
		}
		Inflate.prototype.e = function(c) {
			if (!this.ondata) err(5);
			if (this.d) err(4);
			if (!this.p.length) this.p = c;
			else if (c.length) {
				var n = new u8(this.p.length + c.length);
				n.set(this.p), n.set(c, this.p.length), this.p = n;
			}
		};
		Inflate.prototype.c = function(final) {
			this.s.i = +(this.d = final || false);
			var bts = this.s.b;
			var dt = inflt(this.p, this.s, this.o);
			this.ondata(slc(dt, bts, this.s.b), this.d);
			this.o = slc(dt, this.s.b - 32768), this.s.b = this.o.length;
			this.p = slc(this.p, this.s.p / 8 | 0), this.s.p &= 7;
		};
		/**
		* Pushes a chunk to be inflated
		* @param chunk The chunk to push
		* @param final Whether this is the final chunk
		*/
		Inflate.prototype.push = function(chunk, final) {
			this.e(chunk), this.c(final);
		};
		return Inflate;
	}();
	AsyncInflate = /* @__PURE__ */ function() {
		function AsyncInflate(opts, cb) {
			astrmify([bInflt, function() {
				return [astrm, Inflate];
			}], this, StrmOpt.call(this, opts, cb), function(ev) {
				onmessage = astrm(new Inflate(ev.data));
			}, 7, 0);
		}
		return AsyncInflate;
	}();
	Gzip = /* @__PURE__ */ function() {
		function Gzip(opts, cb) {
			this.c = crc();
			this.l = 0;
			this.v = 1;
			Deflate.call(this, opts, cb);
		}
		/**
		* Pushes a chunk to be GZIPped
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		Gzip.prototype.push = function(chunk, final) {
			this.c.p(chunk);
			this.l += chunk.length;
			Deflate.prototype.push.call(this, chunk, final);
		};
		Gzip.prototype.p = function(c, f) {
			var raw = dopt(c, this.o, this.v && gzhl(this.o), f && 8, this.s);
			if (this.v) gzh(raw, this.o), this.v = 0;
			if (f) wbytes(raw, raw.length - 8, this.c.d()), wbytes(raw, raw.length - 4, this.l);
			this.ondata(raw, f);
		};
		/**
		* Flushes buffered uncompressed data. Useful to immediately retrieve the
		* GZIPped output for small inputs.
		* @param sync Whether to flush to a byte boundary. A sync flush takes 4-5
		*             extra bytes, but guarantees all pushed data is immediately
		*             decompressible.
		*/
		Gzip.prototype.flush = function(sync) {
			Deflate.prototype.flush.call(this, sync);
		};
		return Gzip;
	}();
	AsyncGzip = /* @__PURE__ */ function() {
		function AsyncGzip(opts, cb) {
			astrmify([
				bDflt,
				gze,
				function() {
					return [
						astrm,
						Deflate,
						Gzip
					];
				}
			], this, StrmOpt.call(this, opts, cb), function(ev) {
				onmessage = astrm(new Gzip(ev.data));
			}, 8, 1);
		}
		return AsyncGzip;
	}();
	Gunzip = /* @__PURE__ */ function() {
		function Gunzip(opts, cb) {
			this.v = 1;
			this.r = 0;
			Inflate.call(this, opts, cb);
		}
		/**
		* Pushes a chunk to be GUNZIPped
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		Gunzip.prototype.push = function(chunk, final) {
			Inflate.prototype.e.call(this, chunk);
			this.r += chunk.length;
			if (this.v) {
				var p = this.p.subarray(this.v - 1);
				var s = p.length > 3 ? gzs(p) : 4;
				if (s > p.length) {
					if (!final) return;
				} else if (this.v > 1 && this.onmember) this.onmember(this.r - p.length);
				this.p = p.subarray(s), this.v = 0;
			}
			Inflate.prototype.c.call(this, 0);
			if (this.s.f && !this.s.l) {
				this.v = shft(this.s.p) + 9;
				this.s = { i: 0 };
				this.o = new u8(0);
				this.push(new u8(0), final);
			} else if (final) Inflate.prototype.c.call(this, final);
		};
		return Gunzip;
	}();
	AsyncGunzip = /* @__PURE__ */ function() {
		function AsyncGunzip(opts, cb) {
			var _this = this;
			astrmify([
				bInflt,
				guze,
				function() {
					return [
						astrm,
						Inflate,
						Gunzip
					];
				}
			], this, StrmOpt.call(this, opts, cb), function(ev) {
				var strm = new Gunzip(ev.data);
				strm.onmember = function(offset) {
					return postMessage(offset);
				};
				onmessage = astrm(strm);
			}, 9, 0, function(offset) {
				return _this.onmember && _this.onmember(offset);
			});
		}
		return AsyncGunzip;
	}();
	Zlib = /* @__PURE__ */ function() {
		function Zlib(opts, cb) {
			this.c = adler();
			this.v = 1;
			Deflate.call(this, opts, cb);
		}
		/**
		* Pushes a chunk to be zlibbed
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		Zlib.prototype.push = function(chunk, final) {
			this.c.p(chunk);
			Deflate.prototype.push.call(this, chunk, final);
		};
		Zlib.prototype.p = function(c, f) {
			var raw = dopt(c, this.o, this.v && (this.o.dictionary ? 6 : 2), f && 4, this.s);
			if (this.v) zlh(raw, this.o), this.v = 0;
			if (f) wbytes(raw, raw.length - 4, this.c.d());
			this.ondata(raw, f);
		};
		/**
		* Flushes buffered uncompressed data. Useful to immediately retrieve the
		* zlibbed output for small inputs.
		* @param sync Whether to flush to a byte boundary. A sync flush takes 4-5
		*             extra bytes, but guarantees all pushed data is immediately
		*             decompressible.
		*/
		Zlib.prototype.flush = function(sync) {
			Deflate.prototype.flush.call(this, sync);
		};
		return Zlib;
	}();
	AsyncZlib = /* @__PURE__ */ function() {
		function AsyncZlib(opts, cb) {
			astrmify([
				bDflt,
				zle,
				function() {
					return [
						astrm,
						Deflate,
						Zlib
					];
				}
			], this, StrmOpt.call(this, opts, cb), function(ev) {
				onmessage = astrm(new Zlib(ev.data));
			}, 10, 1);
		}
		return AsyncZlib;
	}();
	Unzlib = /* @__PURE__ */ function() {
		function Unzlib(opts, cb) {
			Inflate.call(this, opts, cb);
			this.v = opts && opts.dictionary ? 2 : 1;
		}
		/**
		* Pushes a chunk to be unzlibbed
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		Unzlib.prototype.push = function(chunk, final) {
			Inflate.prototype.e.call(this, chunk);
			if (this.v) {
				if (this.p.length < 6 && !final) return;
				this.p = this.p.subarray(zls(this.p, this.v - 1)), this.v = 0;
			}
			if (final) {
				if (this.p.length < 4) err(6, "invalid zlib data");
				this.p = this.p.subarray(0, -4);
			}
			Inflate.prototype.c.call(this, final);
		};
		return Unzlib;
	}();
	AsyncUnzlib = /* @__PURE__ */ function() {
		function AsyncUnzlib(opts, cb) {
			astrmify([
				bInflt,
				zule,
				function() {
					return [
						astrm,
						Inflate,
						Unzlib
					];
				}
			], this, StrmOpt.call(this, opts, cb), function(ev) {
				onmessage = astrm(new Unzlib(ev.data));
			}, 11, 0);
		}
		return AsyncUnzlib;
	}();
	Decompress = /* @__PURE__ */ function() {
		function Decompress(opts, cb) {
			this.o = StrmOpt.call(this, opts, cb) || {};
			this.G = Gunzip;
			this.I = Inflate;
			this.Z = Unzlib;
		}
		Decompress.prototype.i = function() {
			var _this = this;
			this.s.ondata = function(dat, final) {
				_this.ondata(dat, final);
			};
		};
		/**
		* Pushes a chunk to be decompressed
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		Decompress.prototype.push = function(chunk, final) {
			if (!this.ondata) err(5);
			if (!this.s) {
				if (this.p && this.p.length) {
					var n = new u8(this.p.length + chunk.length);
					n.set(this.p), n.set(chunk, this.p.length);
				} else this.p = chunk;
				if (this.p.length > 2) {
					this.s = this.p[0] == 31 && this.p[1] == 139 && this.p[2] == 8 ? new this.G(this.o) : (this.p[0] & 15) != 8 || this.p[0] >> 4 > 7 || (this.p[0] << 8 | this.p[1]) % 31 ? new this.I(this.o) : new this.Z(this.o);
					this.i();
					this.s.push(this.p, final);
					this.p = null;
				}
			} else this.s.push(chunk, final);
		};
		return Decompress;
	}();
	AsyncDecompress = /* @__PURE__ */ function() {
		function AsyncDecompress(opts, cb) {
			Decompress.call(this, opts, cb);
			this.queuedSize = 0;
			this.G = AsyncGunzip;
			this.I = AsyncInflate;
			this.Z = AsyncUnzlib;
		}
		AsyncDecompress.prototype.i = function() {
			var _this = this;
			this.s.ondata = function(err, dat, final) {
				_this.ondata(err, dat, final);
			};
			this.s.ondrain = function(size) {
				_this.queuedSize -= size;
				if (_this.ondrain) _this.ondrain(size);
			};
		};
		/**
		* Pushes a chunk to be decompressed
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		AsyncDecompress.prototype.push = function(chunk, final) {
			this.queuedSize += chunk.length;
			Decompress.prototype.push.call(this, chunk, final);
		};
		return AsyncDecompress;
	}();
	fltn = function(d, p, t, o) {
		for (var k in d) {
			var val = d[k], n = p + k, op = o;
			if (Array.isArray(val)) op = mrg(o, val[1]), val = val[0];
			if (ArrayBuffer.isView(val)) t[n] = [val, op];
			else {
				t[n += "/"] = [new u8(0), op];
				fltn(val, n, t, o);
			}
		}
	};
	te = typeof TextEncoder != "undefined" && /*#__PURE__*/ new TextEncoder();
	td = typeof TextDecoder != "undefined" && /*#__PURE__*/ new TextDecoder();
	tds = 0;
	try {
		td.decode(et, { stream: true });
		tds = 1;
	} catch (e) {}
	dutf8 = function(d) {
		for (var r = "", i = 0;;) {
			var c = d[i++];
			var eb = (c > 127) + (c > 223) + (c > 239);
			if (i + eb > d.length) return {
				s: r,
				r: slc(d, i - 1)
			};
			if (!eb) r += String.fromCharCode(c);
			else if (eb == 3) c = ((c & 15) << 18 | (d[i++] & 63) << 12 | (d[i++] & 63) << 6 | d[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
			else if (eb & 1) r += String.fromCharCode((c & 31) << 6 | d[i++] & 63);
			else r += String.fromCharCode((c & 15) << 12 | (d[i++] & 63) << 6 | d[i++] & 63);
		}
	};
	DecodeUTF8 = /* @__PURE__ */ function() {
		/**
		* Creates a UTF-8 decoding stream
		* @param cb The callback to call whenever data is decoded
		*/
		function DecodeUTF8(cb) {
			this.ondata = cb;
			if (tds) this.t = new TextDecoder();
			else this.p = et;
		}
		/**
		* Pushes a chunk to be decoded from UTF-8 binary
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		DecodeUTF8.prototype.push = function(chunk, final) {
			if (!this.ondata) err(5);
			final = !!final;
			if (this.t) {
				this.ondata(this.t.decode(chunk, { stream: true }), final);
				if (final) {
					if (this.t.decode().length) err(8);
					this.t = null;
				}
				return;
			}
			if (!this.p) err(4);
			var dat = new u8(this.p.length + chunk.length);
			dat.set(this.p);
			dat.set(chunk, this.p.length);
			var _a = dutf8(dat), s = _a.s, r = _a.r;
			if (final) {
				if (r.length) err(8);
				this.p = null;
			} else this.p = r;
			this.ondata(s, final);
		};
		return DecodeUTF8;
	}();
	EncodeUTF8 = /* @__PURE__ */ function() {
		/**
		* Creates a UTF-8 decoding stream
		* @param cb The callback to call whenever data is encoded
		*/
		function EncodeUTF8(cb) {
			this.ondata = cb;
		}
		/**
		* Pushes a chunk to be encoded to UTF-8
		* @param chunk The string data to push
		* @param final Whether this is the last chunk
		*/
		EncodeUTF8.prototype.push = function(chunk, final) {
			if (!this.ondata) err(5);
			if (this.d) err(4);
			this.ondata(strToU8(chunk), this.d = final || false);
		};
		return EncodeUTF8;
	}();
	dbf = function(l) {
		return l == 1 ? 3 : l < 6 ? 2 : l == 9 ? 1 : 0;
	};
	slzh = function(d, b) {
		return b + 30 + b2(d, b + 26) + b2(d, b + 28);
	};
	zh = function(d, b, z) {
		var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = strFromU8(d.subarray(b + 46, b + 46 + fnl), !(b2(d, b + 8) & 2048)), es = b + 46 + fnl;
		var _a = z64hs(d, es, efl, z, b4(d, b + 20), b4(d, b + 24), b4(d, b + 42)), sc = _a[0], su = _a[1], off = _a[2];
		return [
			b2(d, b + 10),
			sc,
			su,
			fn,
			es + efl + b2(d, b + 32),
			off
		];
	};
	z64hs = function(d, b, l, z, sc, su, off) {
		var nsc = sc == 0xffffffff, nsu = su == 0xffffffff, noff = off == 0xffffffff, e = b + l;
		var nf = nsc + nsu + noff;
		if (z && nf) {
			for (; b + 4 < e; b += 4 + b2(d, b + 2)) if (b2(d, b) == 1) return [
				nsc ? b8(d, b + 4 + 8 * nsu) : sc,
				nsu ? b8(d, b + 4) : su,
				noff ? b8(d, b + 4 + 8 * (nsu + nsc)) : off,
				1
			];
			if (z < 2) err(13);
		}
		return [
			sc,
			su,
			off,
			0
		];
	};
	exfl = function(ex) {
		var le = 0;
		if (ex) for (var k in ex) {
			var l = ex[k].length;
			if (l > 65535) err(9);
			le += l + 4;
		}
		return le;
	};
	wzh = function(d, b, f, fn, u, c, ce, co) {
		var fl = fn.length, ex = f.extra, col = co && co.length;
		var exl = exfl(ex);
		wbytes(d, b, ce != null ? 33639248 : 67324752), b += 4;
		if (ce != null) d[b++] = 20, d[b++] = f.os;
		d[b] = 20, b += 2;
		d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
		d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
		var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
		if (y < 0 || y > 119) err(10);
		wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
		if (c != -1) {
			wbytes(d, b, f.crc);
			wbytes(d, b + 4, c < 0 ? -c - 2 : c);
			wbytes(d, b + 8, f.size);
		}
		wbytes(d, b + 12, fl);
		wbytes(d, b + 14, exl), b += 16;
		if (ce != null) {
			wbytes(d, b, col);
			wbytes(d, b + 6, f.attrs);
			wbytes(d, b + 10, ce), b += 14;
		}
		d.set(fn, b);
		b += fl;
		if (exl) for (var k in ex) {
			var exf = ex[k], l = exf.length;
			wbytes(d, b, +k);
			wbytes(d, b + 2, l);
			d.set(exf, b + 4), b += 4 + l;
		}
		if (col) d.set(co, b), b += col;
		return b;
	};
	wzf = function(o, b, c, d, e) {
		wbytes(o, b, 0x6054b50);
		wbytes(o, b + 8, c);
		wbytes(o, b + 10, c);
		wbytes(o, b + 12, d);
		wbytes(o, b + 16, e);
	};
	ZipPassThrough = /* @__PURE__ */ function() {
		/**
		* Creates a pass-through stream that can be added to ZIP archives
		* @param filename The filename to associate with this data stream
		*/
		function ZipPassThrough(filename) {
			this.filename = filename;
			this.c = crc();
			this.size = 0;
			this.compression = 0;
		}
		/**
		* Processes a chunk and pushes to the output stream. You can override this
		* method in a subclass for custom behavior, but by default this passes
		* the data through. You must call this.ondata(err, chunk, final) at some
		* point in this method.
		* @param chunk The chunk to process
		* @param final Whether this is the last chunk
		*/
		ZipPassThrough.prototype.process = function(chunk, final) {
			this.ondata(null, chunk, final);
		};
		/**
		* Pushes a chunk to be added. If you are subclassing this with a custom
		* compression algorithm, note that you must push data from the source
		* file only, pre-compression.
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		ZipPassThrough.prototype.push = function(chunk, final) {
			if (!this.ondata) err(5);
			this.c.p(chunk);
			this.size += chunk.length;
			if (final) this.crc = this.c.d();
			this.process(chunk, final || false);
		};
		return ZipPassThrough;
	}();
	ZipDeflate = /* @__PURE__ */ function() {
		/**
		* Creates a DEFLATE stream that can be added to ZIP archives
		* @param filename The filename to associate with this data stream
		* @param opts The compression options
		*/
		function ZipDeflate(filename, opts) {
			var _this = this;
			if (!opts) opts = {};
			ZipPassThrough.call(this, filename);
			this.d = new Deflate(opts, function(dat, final) {
				_this.ondata(null, dat, final);
			});
			this.compression = 8;
			this.flag = dbf(opts.level);
		}
		ZipDeflate.prototype.process = function(chunk, final) {
			try {
				this.d.push(chunk, final);
			} catch (e) {
				this.ondata(e, null, final);
			}
		};
		/**
		* Pushes a chunk to be deflated
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		ZipDeflate.prototype.push = function(chunk, final) {
			ZipPassThrough.prototype.push.call(this, chunk, final);
		};
		return ZipDeflate;
	}();
	AsyncZipDeflate = /* @__PURE__ */ function() {
		/**
		* Creates an asynchronous DEFLATE stream that can be added to ZIP archives
		* @param filename The filename to associate with this data stream
		* @param opts The compression options
		*/
		function AsyncZipDeflate(filename, opts) {
			var _this = this;
			if (!opts) opts = {};
			ZipPassThrough.call(this, filename);
			this.d = new AsyncDeflate(opts, function(err, dat, final) {
				_this.ondata(err, dat, final);
			});
			this.compression = 8;
			this.flag = dbf(opts.level);
			this.terminate = this.d.terminate;
		}
		AsyncZipDeflate.prototype.process = function(chunk, final) {
			this.d.push(chunk, final);
		};
		/**
		* Pushes a chunk to be deflated
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		AsyncZipDeflate.prototype.push = function(chunk, final) {
			ZipPassThrough.prototype.push.call(this, chunk, final);
		};
		return AsyncZipDeflate;
	}();
	Zip = /* @__PURE__ */ function() {
		/**
		* Creates an empty ZIP archive to which files can be added
		* @param cb The callback to call whenever data for the generated ZIP archive
		*           is available
		*/
		function Zip(cb) {
			this.ondata = cb;
			this.u = [];
			this.d = 1;
		}
		/**
		* Adds a file to the ZIP archive
		* @param file The file stream to add
		*/
		Zip.prototype.add = function(file) {
			var _this = this;
			if (!this.ondata) err(5);
			if (this.d & 2) this.ondata(err(4 + (this.d & 1) * 8, 0, 1), null, false);
			else {
				var f = strToU8(file.filename), fl_1 = f.length;
				var com = file.comment, o = com && strToU8(com);
				var u = fl_1 != file.filename.length || o && com.length != o.length;
				var hl_1 = fl_1 + exfl(file.extra) + 30;
				if (fl_1 > 65535) this.ondata(err(11, 0, 1), null, false);
				var header = new u8(hl_1);
				wzh(header, 0, file, f, u, -1);
				var chks_1 = [header];
				var pAll_1 = function() {
					for (var _i = 0, chks_2 = chks_1; _i < chks_2.length; _i++) {
						var chk = chks_2[_i];
						_this.ondata(null, chk, false);
					}
					chks_1 = [];
				};
				var tr_1 = this.d;
				this.d = 0;
				var ind_1 = this.u.length;
				var uf_1 = mrg(file, {
					f,
					u,
					o,
					t: function() {
						if (file.terminate) file.terminate();
					},
					r: function() {
						pAll_1();
						if (tr_1) {
							var nxt = _this.u[ind_1 + 1];
							if (nxt) nxt.r();
							else _this.d = 1;
						}
						tr_1 = 1;
					}
				});
				var cl_1 = 0;
				file.ondata = function(err, dat, final) {
					if (err) {
						_this.ondata(err, dat, final);
						_this.terminate();
					} else {
						cl_1 += dat.length;
						chks_1.push(dat);
						if (final) {
							var dd = new u8(16);
							wbytes(dd, 0, 0x8074b50);
							wbytes(dd, 4, file.crc);
							wbytes(dd, 8, cl_1);
							wbytes(dd, 12, file.size);
							chks_1.push(dd);
							uf_1.c = cl_1, uf_1.b = hl_1 + cl_1 + 16, uf_1.crc = file.crc, uf_1.size = file.size;
							if (tr_1) uf_1.r();
							tr_1 = 1;
						} else if (tr_1) pAll_1();
					}
				};
				this.u.push(uf_1);
			}
		};
		/**
		* Ends the process of adding files and prepares to emit the final chunks.
		* This *must* be called after adding all desired files for the resulting
		* ZIP file to work properly.
		*/
		Zip.prototype.end = function() {
			var _this = this;
			if (this.d & 2) {
				this.ondata(err(4 + (this.d & 1) * 8, 0, 1), null, true);
				return;
			}
			if (this.d) this.e();
			else this.u.push({
				r: function() {
					if (!(_this.d & 1)) return;
					_this.u.splice(-1, 1);
					_this.e();
				},
				t: function() {}
			});
			this.d = 3;
		};
		Zip.prototype.e = function() {
			var bt = 0, l = 0, tl = 0;
			for (var _i = 0, _a = this.u; _i < _a.length; _i++) {
				var f = _a[_i];
				tl += 46 + f.f.length + exfl(f.extra) + (f.o ? f.o.length : 0);
			}
			var out = new u8(tl + 22);
			for (var _b = 0, _c = this.u; _b < _c.length; _b++) {
				var f = _c[_b];
				wzh(out, bt, f, f.f, f.u, -f.c - 2, l, f.o);
				bt += 46 + f.f.length + exfl(f.extra) + (f.o ? f.o.length : 0), l += f.b;
			}
			wzf(out, bt, this.u.length, tl, l);
			this.ondata(null, out, true);
			this.d = 2;
		};
		/**
		* A method to terminate any internal workers used by the stream. Subsequent
		* calls to add() will fail.
		*/
		Zip.prototype.terminate = function() {
			for (var _i = 0, _a = this.u; _i < _a.length; _i++) _a[_i].t();
			this.d = 2;
		};
		return Zip;
	}();
	UnzipPassThrough = /* @__PURE__ */ function() {
		function UnzipPassThrough() {}
		UnzipPassThrough.prototype.push = function(chunk, final) {
			this.ondata(null, chunk, final);
		};
		UnzipPassThrough.compression = 0;
		return UnzipPassThrough;
	}();
	UnzipInflate = /* @__PURE__ */ function() {
		/**
		* Creates a DEFLATE decompression that can be used in ZIP archives
		*/
		function UnzipInflate() {
			var _this = this;
			this.i = new Inflate(function(dat, final) {
				_this.ondata(null, dat, final);
			});
		}
		UnzipInflate.prototype.push = function(chunk, final) {
			try {
				this.i.push(chunk, final);
			} catch (e) {
				this.ondata(e, null, final);
			}
		};
		UnzipInflate.compression = 8;
		return UnzipInflate;
	}();
	AsyncUnzipInflate = /* @__PURE__ */ function() {
		/**
		* Creates a DEFLATE decompression that can be used in ZIP archives
		*/
		function AsyncUnzipInflate(_, sz) {
			var _this = this;
			if (sz < 32e4) this.i = new Inflate(function(dat, final) {
				_this.ondata(null, dat, final);
			});
			else {
				this.i = new AsyncInflate(function(err, dat, final) {
					_this.ondata(err, dat, final);
				});
				this.terminate = this.i.terminate;
			}
		}
		AsyncUnzipInflate.prototype.push = function(chunk, final) {
			if (this.i.terminate) chunk = slc(chunk, 0);
			this.i.push(chunk, final);
		};
		AsyncUnzipInflate.compression = 8;
		return AsyncUnzipInflate;
	}();
	Unzip = /* @__PURE__ */ function() {
		/**
		* Creates a ZIP decompression stream
		* @param cb The callback to call whenever a file in the ZIP archive is found
		*/
		function Unzip(cb) {
			this.onfile = cb;
			this.k = [];
			this.o = { 0: UnzipPassThrough };
			this.p = et;
		}
		/**
		* Pushes a chunk to be unzipped
		* @param chunk The chunk to push
		* @param final Whether this is the last chunk
		*/
		Unzip.prototype.push = function(chunk, final) {
			var _this = this;
			if (!this.onfile) err(5);
			if (!this.p) err(4);
			if (this.c > 0) {
				var len = Math.min(this.c, chunk.length);
				var toAdd = chunk.subarray(0, len);
				this.c -= len;
				if (this.d) this.d.push(toAdd, !this.c);
				else this.k[0].push(toAdd);
				chunk = chunk.subarray(len);
				if (chunk.length) return this.push(chunk, final);
			} else {
				var f = 0, i = 0, is = void 0, buf = void 0;
				if (!this.p.length) buf = chunk;
				else if (!chunk.length) buf = this.p;
				else {
					buf = new u8(this.p.length + chunk.length);
					buf.set(this.p), buf.set(chunk, this.p.length);
				}
				var l = buf.length, oc = this.c, add = oc && this.d;
				var _loop_2 = function() {
					var sig = b4(buf, i);
					if (sig == 67324752) {
						f = 1, is = i;
						this_1.d = null;
						this_1.c = 0;
						var bf = b2(buf, i + 6), cmp_1 = b2(buf, i + 8), u = bf & 2048, dd = bf & 8, fnl = b2(buf, i + 26), es = b2(buf, i + 28);
						if (l > i + 30 + fnl + es) {
							var chks_3 = [];
							this_1.k.unshift(chks_3);
							f = 2;
							var lsc = b4(buf, i + 18), lsu = b4(buf, i + 22);
							var fn_1 = strFromU8(buf.subarray(i + 30, i += 30 + fnl), !u);
							var _a = z64hs(buf, i, es, 2, lsc, lsu, 0), sc_1 = _a[0], su_1 = _a[1], z64 = _a[3];
							if (dd) sc_1 = -1 - z64;
							i += es;
							this_1.c = sc_1;
							var d_1;
							var file_1 = {
								name: fn_1,
								compression: cmp_1,
								start: function() {
									if (!file_1.ondata) err(5);
									if (!sc_1) file_1.ondata(null, et, true);
									else {
										var ctr = _this.o[cmp_1];
										if (!ctr) file_1.ondata(err(14, "unknown compression type " + cmp_1, 1), null, false);
										d_1 = sc_1 < 0 ? new ctr(fn_1) : new ctr(fn_1, sc_1, su_1);
										d_1.ondata = function(err, dat, final) {
											file_1.ondata(err, dat, final);
										};
										for (var _i = 0, chks_4 = chks_3; _i < chks_4.length; _i++) {
											var dat = chks_4[_i];
											d_1.push(dat, false);
										}
										if (_this.k[0] == chks_3 && _this.c) _this.d = d_1;
										else d_1.push(et, true);
									}
								},
								terminate: function() {
									if (d_1 && d_1.terminate) d_1.terminate();
								}
							};
							if (sc_1 >= 0) file_1.size = sc_1, file_1.originalSize = su_1;
							this_1.onfile(file_1);
						}
						return "break";
					} else if (oc) {
						if (sig == 0x8074b50) {
							is = i += 12 + (oc == -2 && 8), f = 3, this_1.c = 0;
							return "break";
						} else if (sig == 33639248) {
							is = i -= 4, f = 3, this_1.c = 0;
							return "break";
						}
					}
				};
				var this_1 = this;
				for (; i < l - 4; ++i) if (_loop_2() === "break") break;
				this.p = et;
				if (oc < 0) {
					var dat = f ? buf.subarray(0, is - 12 - (oc == -2 && 8) - (b4(buf, is - 16) == 0x8074b50 && 4)) : buf.subarray(0, i);
					if (add) add.push(dat, !!f);
					else this.k[+(f == 2)].push(dat);
				}
				if (f & 2) return this.push(buf.subarray(i), final);
				this.p = buf.subarray(i);
			}
			if (final) {
				if (this.c) err(13);
				this.p = null;
			}
		};
		/**
		* Registers a decoder with the stream, allowing for files compressed with
		* the compression type provided to be expanded correctly
		* @param decoder The decoder constructor
		*/
		Unzip.prototype.register = function(decoder) {
			this.o[decoder.compression] = decoder;
		};
		return Unzip;
	}();
	mt = typeof queueMicrotask == "function" ? queueMicrotask : typeof setTimeout == "function" ? setTimeout : function(fn) {
		fn();
	};
}));
// src/downloads/site-lists.ts
const fromSite = (url) => fetch(url);
/** The address of one of the site's folders, ending in "/". */
function siteFolder(name) {
	return new URL(`/${name}/`, typeof location === "undefined" ? "http://localhost/" : location.href).href;
}
async function gunzipText(bytes) {
	if (bytes[0] !== 31 || bytes[1] !== 139) return new TextDecoder().decode(bytes);
	if (typeof DecompressionStream === "function") {
		const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
		return new Response(stream).text();
	}
	const { gunzipSync } = await Promise.resolve().then(() => (init_esm(), esm_exports));
	return new TextDecoder().decode(gunzipSync(bytes));
}
/** The text of a gzipped file of the site ("words/th.txt.gz"), or null when the site does not have it. Rejects without a connection. */
async function siteText(path, fetchFile = fromSite) {
	const [folder, name] = path.split("/");
	const response = await fetchFile(`${siteFolder(folder)}${name}`);
	return response.ok ? gunzipText(new Uint8Array(await response.arrayBuffer())) : null;
}
/** Have `make` run once for each key, such as a language, for as long as it gives something. */
function onceEach(make) {
	const made = /* @__PURE__ */ new Map();
	const load = (key, fetchFile) => {
		const before = made.get(key);
		if (before) return before;
		const making = make(key, fetchFile).catch(() => null).then((result) => {
			if (result === null && made.get(key) === making) made.delete(key);
			return result;
		});
		made.set(key, making);
		return making;
	};
	return {
		load,
		forget: (key) => void made.delete(key)
	};
}
/** A list of the site for each key: its file, and how its text is read. */
function siteLists(path, read) {
	return onceEach(async (key, fetchFile) => {
		const text = await siteText(path(key), fetchFile);
		return text === null ? null : read(text, key);
	});
}
// src/text/arabic-marks.ts
/**
* Arabic vowel marks (fathatan to sukun, U+064B to U+0652), superscript alef (U+0670) and tatweel (U+0640): what a
* word's key leaves out (src/text/word-key.ts). A module of its own, with no imports, so that the build tools can
* read it too (tools/build-families.mjs).
*/
const ARABIC_MARKS = /[ً-ْٰـ]/gu;
new RegExp(ARABIC_MARKS.source, "u");
// src/languages/most-languages.ts
/**
* The answers that more than half of the languages share. A language's own file says only where it differs, and a
* question that is not here has to be answered in every file. tests/language-descriptions.test.ts lists the languages
* that rely on each answer, so that a new language is asked every question.
*/
const MOST_LANGUAGES = {
	offered: {
		fewBooksOnGutenberg: "no",
		formExample: "not checked"
	},
	writing: {
		alphabet: "Latin",
		ownLetters: "not checked",
		shortVowelsLeftOut: "no",
		savedSpelling: "no",
		bookFont: "no",
		spacesBetweenWords: "yes",
		rightToLeft: "no",
		nounsHaveCapitals: "no",
		capitalsInLongNames: "not checked",
		quotationMarks: "not checked",
		wordsUnlikeNeighbour: "no",
		markSideInVerticalText: "no",
		twoSetsOfCharacters: "no",
		readingAboveCharacters: "no"
	},
	words: {
		afterDividing: "no",
		smallerWords: "no",
		sentenceEndsWithSpace: "no",
		titlesWithFullStop: "not checked",
		surelyNames: "not checked",
		needsLanguagePack: "no",
		joinedByApostrophe: "not checked",
		startWithApostrophe: "not checked",
		hyphenJoins: "not checked",
		smallWordsInNames: "not checked",
		suggestNames: "no"
	},
	dictionaryForm: {
		askedForAForm: "not checked",
		otherSpellings: "not checked",
		missingFromTable: "not checked",
		separateParticles: "not checked",
		joinedWords: "not checked",
		joinedPronouns: "not checked",
		olderSpellings: "not checked",
		declinedParticiples: "not checked",
		agreeingParticiples: "not checked",
		lastVerb: "not checked",
		genitiveS: "not checked",
		nameEndings: "not checked"
	},
	definitions: {
		adjectives: "not checked",
		articleNotPronoun: "not checked",
		determinersBeforeNoun: "not checked",
		nounLikeNumber: "not checked",
		infinitiveAfter: "not checked",
		nounsForActs: "no",
		secondNameOnWiktionary: "no",
		askForPageAtOnce: "not checked",
		searchFindsForm: "not checked"
	}
};
// src/languages/own-answers.ts
/** A language's full description: its own answers, and those of most languages where it gives none. */
function withSharedAnswers(shared, own) {
	const answers = own;
	const areas = Object.entries(shared).map(([area, sharedAnswers]) => [area, {
		...sharedAnswers,
		...answers[area]
	}]);
	return {
		code: own.code,
		...Object.fromEntries(areas)
	};
}
// src/languages/describe.ts
/** The first half of a language's description: what the start page and the look-up need. */
const describe = (own) => withSharedAnswers(MOST_LANGUAGES, own);
// src/languages/arabic.ts
const ARABIC$1 = describe({
	code: "ar",
	offered: {
		name: "Arabic",
		starterBook: {
			title: "قصص من أفريقيا",
			author: "كتب القصص الأفريقية",
			file: "ar.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "الثعلب البني السريع يقفز فوق الكلب الكسول.",
			words: ["الثعلب", "الكلب"],
			letters: "أب"
		},
		definitionScore: {
			fit: 93,
			misleading: 4,
			measured: "2026-12-25"
		},
		phraseScore: "not checked"
	},
	writing: {
		savedSpelling: { marksLeftOut: {
			marks: ARABIC_MARKS,
			name: "vowel marks"
		} },
		bookFont: {
			family: "Scheherazade New",
			sample: "ب"
		},
		rightToLeft: "yes",
		commonWords: "no",
		alphabet: "Arabic",
		headingWords: {
			chapter: ["الفصل"],
			part: ["الجزء"]
		},
		shortVowelsLeftOut: "yes"
	},
	words: {
		joinedByApostrophe: "no",
		startWithApostrophe: "no",
		smallWordsInNames: "no"
	},
	dictionaryForm: { otherSpellings: "without hamza" },
	definitions: {
		nameOnWiktionary: "Arabic",
		searchFindsForm: {
			value: "no",
			measured: "2026-11"
		},
		nounsForActs: "yes"
	}
});
// src/languages/chinese.ts
const CHINESE$1 = describe({
	code: "zh",
	offered: {
		name: "Chinese",
		starterBook: {
			title: "非洲故事集",
			author: "非洲故事書",
			file: "zh.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "敏捷的棕色狐狸跳过了懒惰的狗。",
			words: ["狐狸", "狗"],
			letters: "字"
		},
		definitionScore: {
			fit: 90,
			misleading: 6,
			measured: "2026-12-15"
		},
		phraseScore: {
			right: 96,
			misleading: 4,
			missed: 10,
			grammar: true,
			measured: "2026-12-17"
		}
	},
	writing: {
		bookFont: {
			family: "Noto Serif SC",
			sample: "中"
		},
		twoSetsOfCharacters: "yes",
		readingAboveCharacters: "words",
		spacesBetweenWords: "no",
		quotationMarks: ["「", "」"],
		commonWords: "no",
		markSideInVerticalText: "right",
		alphabet: "Chinese characters and kana",
		headingWords: "around the number"
	},
	words: {
		needsLanguagePack: "yes",
		joinedByApostrophe: "no",
		startWithApostrophe: "no",
		smallWordsInNames: "no",
		suggestNames: "yes",
		smallerWords: "its characters"
	},
	definitions: {
		nameOnWiktionary: "Chinese",
		askForPageAtOnce: {
			value: "yes",
			measured: "2026-11"
		}
	}
});
// src/languages/word-set.ts
/** The words of a text, in lower case: lists of a language's little words are easier to read as text. */
const wordSet = (text) => new Set(text.trim().toLowerCase().split(/\s+/u));
// src/languages/danish.ts
const DANISH$2 = describe({
	code: "da",
	offered: {
		name: "Danish",
		starterBook: {
			title: "Fortællinger fra Global Storybooks",
			author: "African Storybook",
			file: "da.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "Den hurtige brune ræv springer over den dovne hund.",
			words: ["ræv", "hund"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 90,
			misleading: 3,
			measured: "2026-12-15"
		},
		phraseScore: {
			right: 93,
			misleading: 8,
			missed: 4,
			grammar: true,
			measured: "2026-12-16"
		},
		formExample: ["gik", "gå"]
	},
	writing: {
		commonWords: "og i det som en er på af for med til den ikke har de jeg om var så han hun et at",
		wordsUnlikeNeighbour: {
			neighbour: "nb",
			words: "af at mig dig sig nu efter noget blev havde lidt hende hvad mod"
		},
		headingWords: {
			chapter: ["kapitel"],
			part: ["del"]
		}
	},
	words: { titlesWithFullStop: [
		"Hr",
		"Dr",
		"Prof"
	] },
	dictionaryForm: {
		askedForAForm: "the table first",
		genitiveS: "in the table",
		olderSpellings: {
			changes: [{
				from: "aa",
				to: "å"
			}],
			first: {
				skulde: "skulle",
				vilde: "ville"
			},
			hallmarks: /* @__PURE__ */ new Set([
				"paa",
				"saa",
				"naar",
				"faa",
				"gaa",
				"staa",
				"maatte",
				"ogsaa",
				"skulde",
				"vilde",
				"aar",
				"haand",
				"laa",
				"saae",
				"blaa"
			])
		},
		joinedWords: {
			dividedAt: "letters",
			linkers: ["s", "e"],
			prefixes: /* @__PURE__ */ new Set([
				"u",
				"und",
				"mis",
				"van",
				"be",
				"sam"
			]),
			suffixes: /* @__PURE__ */ new Set(["hed", "løs"]),
			linkingSAfter: [
				"ing",
				"hed",
				"tion",
				"dom",
				"else",
				"skab",
				"tet",
				"handel"
			],
			verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
			nounEndings: [
				"",
				"en",
				"et",
				"n",
				"er",
				"r",
				"ene",
				"ne",
				"e"
			],
			nameGenitives: ["s"],
			namesLikeTwoWords: true,
			mostlyMissingFromTable: true
		},
		separateParticles: {
			stand: "after the verb",
			particles: wordSet("af bort efter fast fra frem hjem igen ind løs med ned om op over på sammen til tilbage ud væk"),
			mayStandBetween: wordSet("den ikke aldrig også altid bare jo nok vel"),
			alsoPrepositions: wordSet("af efter fra med om over på til")
		}
	},
	definitions: {
		nameOnWiktionary: "Danish",
		adjectives: "before the noun"
	}
});
// src/languages/dutch.ts
const DUTCH$1 = describe({
	code: "nl",
	offered: {
		name: "Dutch",
		starterBook: {
			title: "Verhalen van Global Storybooks",
			author: "African Storybook",
			file: "nl.epub",
			levels: [5, 5]
		},
		sample: {
			sentence: "De snelle bruine vos springt over de luie hond.",
			words: ["vos", "hond"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 96,
			misleading: 1,
			measured: "2026-12-24"
		},
		phraseScore: "not checked",
		formExample: ["ging", "gaan"]
	},
	writing: {
		commonWords: "de het een en van ik te dat die in is niet op hij zij met voor was maar ze er aan",
		headingWords: {
			chapter: ["hoofdstuk"],
			part: ["deel"]
		},
		capitalsInLongNames: "yes"
	},
	words: {
		startWithApostrophe: [
			"t",
			"s",
			"n",
			"k",
			"m",
			"r",
			"ns"
		],
		smallWordsInNames: [
			"van",
			"der",
			"de"
		],
		titlesWithFullStop: [
			"Dr",
			"Drs",
			"Prof"
		]
	},
	dictionaryForm: {
		askedForAForm: "endings first",
		agreeingParticiples: {
			endings: ["e"],
			first: "",
			isParticipleOf: (word, verb) => /n$/u.test(verb) && /(?:[td]|en)$/u.test(word) && word !== `${verb}d`
		},
		joinedWords: {
			dividedAt: "letters",
			linkers: [
				"s",
				"en",
				"e"
			],
			prefixes: /* @__PURE__ */ new Set([
				"on",
				"mis",
				"be",
				"ver",
				"ont",
				"her",
				"ge"
			]),
			suffixes: /* @__PURE__ */ new Set([
				"heid",
				"loos",
				"schap"
			]),
			endingsAfterDouble: [
				"e",
				"en",
				"er",
				"ere",
				"st",
				"ste",
				"s"
			],
			nameGenitives: ["s"],
			namesLikeTwoWords: true
		},
		separateParticles: {
			stand: "at the end of the clause",
			particles: wordSet("aan af achter achterna bij binnen buiten dicht door in langs mee mis na neer om op open over samen tegen terug thuis toe uit vast voor voorbij weg"),
			prepositionLeftBehindBy: /* @__PURE__ */ new Set([
				"er",
				"daar",
				"hier",
				"waar"
			]),
			neverJoined: /* @__PURE__ */ new Set(["zijn"])
		}
	},
	definitions: {
		nameOnWiktionary: "Dutch",
		adjectives: "before the noun"
	}
});
// src/languages/english.ts
const ENGLISH$1 = describe({
	code: "en",
	offered: {
		name: "English",
		starterBook: {
			title: "Stories from Global Storybooks",
			author: "African Storybook",
			file: "en.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "The quick brown fox jumps over the lazy dog.",
			words: ["fox", "dog"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 87,
			misleading: 4,
			measured: "2026-12-24"
		},
		phraseScore: "not checked"
	},
	writing: {
		capitalsInLongNames: "yes",
		commonWords: "the and of to is was that with he she it you his her which this have not but are were for had they",
		headingWords: {
			chapter: ["chapter"],
			part: ["part", "book"]
		}
	},
	words: {
		titlesWithFullStop: [
			"Mr",
			"Mrs",
			"Ms",
			"Messrs",
			"Dr",
			"Prof",
			"Rev"
		],
		surelyNames: wordSet(`
      alfredo barb bernard bob bobby carol chuck craig dick don frank gary gene glen harry jack jane jay
      jean jeff jim jimmy joan john johnny johnson kit mac mike mr mrs ms nancy nick pat paul peter rob ron sue ted thomas tim tom tommy tony wade warren
    `)
	},
	definitions: {
		nameOnWiktionary: "English",
		adjectives: "before the noun",
		infinitiveAfter: "to"
	}
});
// src/languages/finnish-participles.ts
/** Finnish case endings after the vowel of a participle, where it is one thing and where it is several (olevasta, olevista). */
const FINNISH_CASES = [
	"ssa",
	"sta",
	"lla",
	"lta",
	"lle",
	"ksi"
];
/** The same ending after front vowels: -ssä for -ssa. */
const front = (ending) => ending.replace(/a/gu, "ä").replace(/u/gu, "y");
const bothVowels = (kind) => [kind, {
	...kind,
	endings: kind.endings.map(front),
	first: front(kind.first)
}];
const FINNISH$1 = describe({
	code: "fi",
	offered: {
		name: "Finnish",
		starterBook: {
			title: "Opiskelijan hetkiä",
			author: "VIERKO 2 -hanke",
			file: "fi.epub",
			stories: 21
		},
		sample: {
			sentence: "Nopea ruskea kettu hyppää laiskan koiran yli.",
			words: ["kettu", "koira"],
			wordsInSentence: ["kettu", "koiran"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 88,
			misleading: 3,
			measured: "2026-12-16"
		},
		phraseScore: {
			right: 85,
			misleading: 10,
			missed: 7,
			grammar: true,
			measured: "2026-12-15"
		}
	},
	writing: {
		commonWords: "ja on ei se että oli hän mutta kun niin myös ole mitä joka tämä kuin olen sen nyt vain",
		headingWords: {
			chapter: ["kappale", "luku"],
			part: ["osa"]
		}
	},
	dictionaryForm: {
		askedForAForm: "the table first",
		declinedParticiples: {
			verb: /[aä]$/u,
			kinds: [
				...bothVowels({
					stem: /[aeiouyäö][mv]$/u,
					endings: [
						"an",
						"aa",
						"at",
						"aan",
						"ana",
						...FINNISH_CASES.map((c) => `a${c}`),
						"ia",
						"ien",
						"iin",
						"ina",
						...FINNISH_CASES.map((c) => `i${c}`)
					],
					first: "a"
				}),
				...bothVowels({
					stem: /t$/u,
					endings: [
						"ua",
						"una",
						"uun",
						"uja",
						"ujen",
						"uina",
						"uihin"
					],
					first: "u"
				}),
				...[
					{
						stem: /[aeiouyäö]t$/u,
						short: ""
					},
					{
						stem: /h$/u,
						short: "d"
					},
					{
						stem: /l$/u,
						short: "l"
					},
					{
						stem: /r$/u,
						short: "r"
					},
					{
						stem: /n$/u,
						short: "n"
					},
					{
						stem: /s$/u,
						short: "t"
					}
				].flatMap(({ stem, short }) => bothVowels({
					stem,
					endings: [
						"un",
						"ut",
						...FINNISH_CASES.flatMap((c) => [`u${c}`, `ui${c}`])
					].map((ending) => short + ending),
					first: "tu"
				})),
				...["ut", "yt"].map((first) => ({
					stem: /[nlrs]$/u,
					endings: [
						"een",
						"eet",
						"eena",
						"eeseen",
						"eiden",
						"eita",
						"eina",
						"eisiin",
						...FINNISH_CASES.flatMap((c) => [`ee${c}`, `ei${c}`])
					].flatMap((e) => [e, front(e)]),
					first
				})),
				...bothVowels({
					stem: /[eaiouyäö]$/u,
					endings: [
						"mman",
						"mmat",
						"mpaa",
						"mpaan",
						"mpana",
						"mpia",
						"mpien",
						"mpiin",
						"mpina",
						...FINNISH_CASES.flatMap((c) => [`mma${c}`, `mmi${c}`])
					],
					first: "mpi",
					ofAdjective: true
				}),
				...bothVowels({
					stem: /i$/u,
					endings: [
						"nta",
						"mman",
						"mmat",
						"mpaan",
						"mpana",
						"mpia",
						"mpien",
						"mpiin",
						"mpina",
						...FINNISH_CASES.flatMap((c) => [`mma${c}`, `mmi${c}`])
					],
					first: "n",
					ofAdjective: true
				}),
				...bothVowels({
					stem: /[aeiouyäö]t$/u,
					endings: ["a"],
					first: "aan"
				})
			]
		},
		joinedWords: {
			dividedAt: "letters",
			linkers: ["n"],
			suffixes: new Set("isi nee ani alla ansa isiin tää taa tama tämä siin taan naan takaan säkään siä asi ien ina sia enä kaa tii tän jaan leen ineen teen silla siksi rikin sinkin jakin sakin tikin okin näkin täkin tokin nakin säkin kosta tuttuaan".split(" ")),
			onlyPartsInTheTable: true,
			nameGenitives: ["n"]
		}
	},
	definitions: {
		nameOnWiktionary: "Finnish",
		searchFindsForm: {
			value: "yes",
			measured: "2026-11"
		}
	}
});
// src/languages/french.ts
const FRENCH$2 = describe({
	code: "fr",
	offered: {
		name: "French",
		starterBook: {
			title: "Histoires de Global Storybooks",
			author: "African Storybook",
			file: "fr.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "Le renard brun rapide saute par-dessus le chien paresseux.",
			words: ["renard", "chien"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 95,
			misleading: 2,
			measured: "2026-12-24"
		},
		phraseScore: {
			right: 90,
			misleading: 10,
			missed: 6,
			grammar: true,
			measured: "2026-12-16"
		},
		formExample: ["allons", "aller"]
	},
	writing: {
		commonWords: "le la les de des et est un une du que qui dans pour pas ne il elle au sur avec se ce son sa était",
		headingWords: {
			chapter: ["chapitre"],
			part: ["partie", "livre"]
		}
	},
	words: {
		joinedByApostrophe: [
			"l",
			"d",
			"j",
			"m",
			"t",
			"s",
			"n",
			"c",
			"qu",
			"jusqu",
			"lorsqu",
			"puisqu",
			"quoiqu"
		],
		hyphenJoins: "no",
		smallWordsInNames: [
			"de",
			"du",
			"des",
			"la",
			"le"
		],
		afterDividing: "leave out the t of a-t-il",
		titlesWithFullStop: [
			"Mme",
			"Mlle",
			"Mmes",
			"Dr"
		]
	},
	dictionaryForm: { agreeingParticiples: {
		endings: [
			"es",
			"e",
			"s"
		],
		first: "",
		feminineHasOwnPage: true,
		isParticipleOf: (word, verb) => /er$/u.test(verb) ? word === verb.replace(/er$/u, "é") : /(?:ir|re)$/u.test(verb) && /[iust]$/u.test(word) && !/ant$/u.test(word)
	} },
	definitions: {
		nameOnWiktionary: "French",
		adjectives: "some before the noun",
		determinersBeforeNoun: /* @__PURE__ */ new Set(["certain", "certaine"]),
		articleNotPronoun: { unlessAfter: wordSet("qui ne n on sans me te se nous vous je tu il elle ils elles") }
	}
});
// src/languages/german.ts
const GERMAN$1 = describe({
	code: "de",
	offered: {
		name: "German",
		starterBook: {
			title: "Geschichten von Global Storybooks",
			author: "African Storybook",
			file: "de.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "Der schnelle braune Fuchs springt über den faulen Hund.",
			words: ["Fuchs", "Hund"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 92,
			misleading: 3,
			measured: "2026-12-24"
		},
		phraseScore: {
			right: 93,
			misleading: 8,
			missed: 4,
			grammar: true,
			measured: "2026-12-16"
		},
		formExample: ["ging", "gehen"]
	},
	writing: {
		nounsHaveCapitals: "yes",
		commonWords: "der die das und ist nicht ein eine zu den dem mit sich auf des von er sie es ich war auch aber",
		headingWords: {
			chapter: ["kapitel"],
			part: ["teil", "buch"]
		}
	},
	words: { titlesWithFullStop: [
		"Hr",
		"Hrn",
		"Fr",
		"Frl",
		"Dr",
		"Prof"
	] },
	dictionaryForm: {
		askedForAForm: "endings first",
		joinedWords: {
			dividedAt: "letters",
			linkers: [
				"es",
				"s",
				"en",
				"n",
				"e"
			],
			prefixes: /* @__PURE__ */ new Set([
				"un",
				"miss",
				"be",
				"ver",
				"zer",
				"ent",
				"er",
				"ur",
				"ge",
				"haupt"
			]),
			suffixes: /* @__PURE__ */ new Set([
				"heit",
				"keit",
				"los",
				"schaft"
			]),
			endingsAfterDouble: [
				"e",
				"en",
				"em",
				"er",
				"es",
				"n",
				"s",
				"ern",
				"ens"
			],
			secondPartAsPrinted: true,
			nameGenitives: ["es", "s"]
		},
		separateParticles: {
			stand: "at the end of the clause",
			particles: wordSet("ab an auf aus bei dar davon durch ein empor entgegen fest fort heim her herab heran herauf heraus herbei herein herum herunter hervor hin hinab hinauf hinaus hinein hinterher hinüber hinunter los mit nach nieder statt teil um vor voran voraus vorbei vorüber weg weiter wieder zu zurecht zurück zusammen hinzu zustande zugrunde dran drauf drin rein raus rüber runter rum auseinander aufeinander beisammen entlang gegenüber abhanden übrig dazwischen"),
			neverJoined: /* @__PURE__ */ new Set(["sein"]),
			adverbsLikeVerbs: /* @__PURE__ */ new Set(["mal"])
		}
	},
	definitions: {
		nameOnWiktionary: "German",
		askForPageAtOnce: {
			value: "no",
			measured: "2026-11"
		},
		searchFindsForm: {
			value: "no",
			measured: "2026-11"
		}
	}
});
// src/languages/hindi.ts
const HINDI$1 = describe({
	code: "hi",
	offered: {
		name: "Hindi",
		starterBook: {
			title: "अफ़्रीका की कहानियाँ",
			author: "अफ़्रीकी कहानी पुस्तक",
			file: "hi.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर से कूदती है।",
			words: ["लोमड़ी", "कुत्ता"],
			wordsInSentence: ["लोमड़ी", "कुत्ते"],
			letters: "क"
		},
		definitionScore: {
			fit: 85,
			misleading: 2,
			measured: "2026-12-16"
		},
		phraseScore: "not checked"
	},
	writing: {
		bookFont: {
			family: "Eczar",
			sample: "क"
		},
		commonWords: "no",
		alphabet: "Devanagari",
		headingWords: {
			chapter: ["अध्याय"],
			part: ["भाग"]
		}
	},
	words: {
		joinedByApostrophe: "no",
		startWithApostrophe: "no",
		smallWordsInNames: "no"
	},
	dictionaryForm: { otherSpellings: "without nukta" },
	definitions: {
		nameOnWiktionary: "Hindi",
		searchFindsForm: {
			value: "yes",
			measured: "2026-11"
		}
	}
});
// src/languages/indonesian.ts
const INDONESIAN$1 = describe({
	code: "id",
	offered: {
		name: "Indonesian",
		starterBook: {
			title: "Cerita dari Berbagai Negeri",
			author: "The Asia Foundation",
			file: "id.epub",
			levels: [
				9,
				9,
				7,
				2,
				2
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "Seekor rubah cokelat yang cepat melompati anjing yang malas.",
			words: ["rubah", "anjing"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 89,
			misleading: 3,
			measured: "2026-12-24"
		},
		phraseScore: "not checked"
	},
	writing: {
		commonWords: "yang dan di dengan untuk dari ini itu tidak dia mereka akan ke pada ada adalah juga sudah saya aku kami karena bisa seperti oleh",
		headingWords: {
			chapter: ["bab"],
			part: ["bagian"]
		}
	},
	words: { hyphenJoins: "yes" },
	dictionaryForm: {
		askedForAForm: "endings first",
		missingFromTable: "words with -nya, di- or said twice"
	},
	definitions: { nameOnWiktionary: "Indonesian" }
});
// src/languages/italian.ts
const ITALIAN$2 = describe({
	code: "it",
	offered: {
		name: "Italian",
		starterBook: {
			title: "Storie da Global Storybooks",
			author: "African Storybook",
			file: "it.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "La rapida volpe marrone salta sopra il cane pigro.",
			words: ["volpe", "cane"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 93,
			misleading: 4,
			measured: "2026-12-24"
		},
		phraseScore: {
			right: 81,
			misleading: 14,
			missed: 6,
			grammar: true,
			measured: "2026-12-17"
		},
		formExample: ["andiamo", "andare"]
	},
	writing: {
		commonWords: "il lo la gli le di che e è un una per non con del della si da in al come ma era sono",
		headingWords: {
			chapter: ["capitolo"],
			part: ["parte", "libro"]
		},
		capitalsInLongNames: "yes"
	},
	words: {
		joinedByApostrophe: [
			"l",
			"un",
			"d",
			"c",
			"m",
			"t",
			"s",
			"v",
			"n",
			"gl",
			"dell",
			"nell",
			"all",
			"dall",
			"sull",
			"coll",
			"quell",
			"quest",
			"bell",
			"sant",
			"dov",
			"com",
			"anch",
			"tutt",
			"senz"
		],
		smallWordsInNames: [
			"di",
			"del",
			"della",
			"de"
		],
		titlesWithFullStop: [
			"Sig",
			"Sigg",
			"Dott",
			"Prof"
		]
	},
	dictionaryForm: {
		joinedPronouns: {
			pronouns: [
				["glielo", "it to him, it to her"],
				["gliela", "it to him, it to her"],
				["glieli", "them to him, them to her"],
				["gliele", "them to him, them to her"],
				["gliene", "some to him, some to her"],
				["gli", "to him, to them"],
				["mi", "me, to me"],
				["ti", "you, to you"],
				["ci", "us, to us; there"],
				["vi", "you all, to you all"],
				["si", "himself, herself, themselves"],
				["lo", "it, him"],
				["la", "it, her"],
				["li", "them (men)"],
				["le", "them (women), to her"],
				["ne", "of it, some"],
				["me", "me, to me"],
				["te", "you, to you"],
				["ce", "us, to us; there"],
				["ve", "you all, to you all"],
				["se", "himself, herself, themselves"]
			],
			withHyphen: false,
			takenOffForTheTable: false,
			infinitive: /(?:are|ere|ire|rre)$/u
		},
		agreeingParticiples: {
			endings: [
				"a",
				"i",
				"e"
			],
			first: "o",
			feminineHasOwnPage: true,
			isParticipleOf(word, reflexiveOrNot) {
				const verb = reflexiveOrNot.replace(/rsi$/u, "re");
				if (/are$/u.test(verb) && !/fare$/u.test(verb)) return word === verb.replace(/are$/u, "ato");
				return /(?:fare|[ei]re|rre)$/u.test(verb) && /[ts]o$/u.test(word) && word !== verb.replace(/re$/u, "").slice(0, -1) + "o";
			}
		}
	},
	definitions: {
		nameOnWiktionary: "Italian",
		adjectives: "some before the noun",
		articleNotPronoun: { unlessAfter: wordSet("che non me te se ce ve") }
	}
});
// src/languages/japanese.ts
const JAPANESE$1 = describe({
	code: "ja",
	offered: {
		name: "Japanese",
		starterBook: {
			title: "アフリカのお話",
			author: "アフリカの絵本",
			file: "ja.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "素早い茶色の狐がのろまな犬を飛び越える。",
			words: ["狐", "犬"],
			letters: "字"
		},
		definitionScore: {
			fit: 89,
			misleading: 3,
			measured: "2026-12-24"
		},
		phraseScore: {
			right: 84,
			misleading: 16,
			missed: 10,
			grammar: true,
			measured: "2026-12-17"
		}
	},
	writing: {
		bookFont: {
			family: "Zen Old Mincho",
			sample: "あ"
		},
		readingAboveCharacters: "characters alone",
		spacesBetweenWords: "no",
		quotationMarks: ["「", "」"],
		commonWords: "no",
		markSideInVerticalText: "left",
		alphabet: "Chinese characters and kana",
		ownLetters: {
			letters: /[\p{Script=Hiragana}\p{Script=Katakana}]/u,
			leastShare: .1
		},
		headingWords: "around the number"
	},
	words: {
		needsLanguagePack: "yes",
		joinedByApostrophe: "no",
		startWithApostrophe: "no",
		smallWordsInNames: "no",
		afterDividing: "leave out printed readings",
		smallerWords: "its characters"
	},
	dictionaryForm: { lastVerb: /^[\p{Script=Han}\p{Script=Hiragana}]{3,}$/u },
	definitions: { nameOnWiktionary: "Japanese" }
});
// src/languages/korean.ts
const KOREAN$1 = describe({
	code: "ko",
	offered: {
		name: "Korean",
		starterBook: {
			title: "아프리카 이야기",
			author: "아프리카 그림책",
			file: "ko.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "빠른 갈색 여우가 게으른 개를 뛰어넘습니다.",
			words: ["여우", "개"],
			letters: "가"
		},
		definitionScore: {
			fit: 81,
			misleading: 5,
			measured: "2026-12-16"
		},
		phraseScore: {
			right: 89,
			misleading: 5,
			missed: 2.75,
			grammar: true,
			measured: "2026-12-17"
		}
	},
	writing: {
		bookFont: {
			family: "Noto Serif KR",
			sample: "한"
		},
		commonWords: "no",
		alphabet: "Hangul",
		headingWords: "around the number"
	},
	words: {
		needsLanguagePack: "yes",
		joinedByApostrophe: "no",
		startWithApostrophe: "no",
		smallWordsInNames: "no"
	},
	dictionaryForm: {
		askedForAForm: "endings first",
		lastVerb: /^\p{Script=Hangul}{2,}다$/u,
		joinedWords: { dividedAt: "syllables" }
	},
	definitions: {
		nameOnWiktionary: "Korean",
		askForPageAtOnce: {
			value: "yes",
			measured: "2026-11"
		}
	}
});
// src/languages/norwegian.ts
const NORWEGIAN$2 = describe({
	code: "nb",
	offered: {
		name: "Norwegian",
		starterBook: {
			title: "Fortellinger fra Global Storybooks",
			author: "African Storybook",
			file: "nb.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "Den raske brune reven hopper over den late hunden.",
			words: ["rev", "hund"],
			wordsInSentence: ["reven", "hunden"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 93,
			misleading: 2,
			measured: "2026-12-24"
		},
		phraseScore: {
			right: 95,
			misleading: 2.5,
			missed: 6.25,
			grammar: true,
			measured: "2026-12-17"
		},
		formExample: ["gikk", "gå"]
	},
	writing: {
		commonWords: "og i det som en er på av for med til den ikke har de jeg om var så han hun et å",
		wordsUnlikeNeighbour: {
			neighbour: "da",
			words: "av å meg deg seg nå etter noe ble hadde litt henne hva mot"
		},
		headingWords: {
			chapter: ["kapittel"],
			part: ["del"]
		}
	},
	words: { titlesWithFullStop: [
		"Hr",
		"Dr",
		"Prof"
	] },
	dictionaryForm: {
		askedForAForm: "the table first",
		genitiveS: "not in the table",
		olderSpellings: {
			changes: [
				{
					from: "aa",
					to: "å"
				},
				{
					from: "b",
					to: "p",
					where: "after-vowel"
				},
				{
					from: "d",
					to: "t",
					where: "after-vowel"
				},
				{
					from: "g",
					to: "k",
					where: "after-vowel"
				},
				...[
					"k",
					"t",
					"p",
					"m",
					"n",
					"l",
					"s"
				].map((c) => ({
					from: c,
					to: c + c,
					where: "after-vowel-end"
				})),
				{
					from: "ld",
					to: "ll"
				},
				{
					from: "nd",
					to: "nn"
				},
				{
					from: "ft",
					to: "tt"
				},
				{
					from: "vd",
					to: "dd"
				},
				{
					from: "øi",
					to: "øy"
				},
				{
					from: "ie",
					to: "ye"
				},
				{
					from: "e",
					to: "ei"
				},
				{
					from: "ig",
					to: "eg",
					where: "end"
				},
				{
					from: "f",
					to: "v",
					where: "end"
				},
				{
					from: "d",
					to: "",
					where: "end"
				},
				{
					from: "v",
					to: "",
					where: "end"
				},
				{
					from: "ede",
					to: "et",
					where: "end"
				},
				{
					from: "ede",
					to: "te",
					where: "end"
				},
				{
					from: "ph",
					to: "f"
				},
				{
					from: "th",
					to: "t"
				},
				{
					from: "qv",
					to: "kv"
				},
				{
					from: "ch",
					to: "k"
				},
				{
					from: "tion",
					to: "sjon"
				},
				{
					from: "sion",
					to: "sjon"
				},
				{
					from: "c",
					to: "s"
				},
				{
					from: "c",
					to: "k"
				},
				{
					from: "x",
					to: "ks"
				},
				{
					from: "z",
					to: "s"
				}
			],
			first: {
				mig: "meg",
				dig: "deg",
				sig: "seg",
				af: "av",
				ud: "ut",
				op: "opp",
				efter: "etter",
				derefter: "deretter",
				hvad: "hva",
				kunde: "kunne",
				lidt: "litt",
				mand: "mann",
				vand: "vann",
				øie: "øye",
				øine: "øyne",
				fjeld: "fjell",
				sten: "stein",
				bog: "bok",
				mod: "mot",
				gik: "gikk",
				fik: "fikk",
				nat: "natt",
				hendes: "hennes",
				andet: "annet",
				kjød: "kjøtt",
				grøn: "grønn",
				blev: "ble",
				sagde: "sa",
				havde: "hadde",
				nu: "nå",
				laa: "lå",
				saa: "så",
				fader: "far",
				moder: "mor",
				broder: "bror",
				stod: "sto",
				lod: "lot",
				hvorledes: "hvordan",
				thi: "for",
				vilde: "ville",
				skulde: "skulle",
				ikkun: "kun",
				istand: "i stand",
				iaar: "i år",
				igaar: "i går",
				idag: "i dag",
				imorgen: "i morgen",
				ifjor: "i fjor",
				istykker: "i stykker",
				tilsengs: "til sengs",
				ad: "at"
			},
			hallmarks: /* @__PURE__ */ new Set([
				"saa",
				"sig",
				"nu",
				"blev",
				"skulde",
				"vilde",
				"gik",
				"fik",
				"efter",
				"hvad",
				"mig",
				"dig",
				"faa",
				"gaa",
				"naar",
				"maatte",
				"hendes",
				"andet",
				"ogsaa",
				"op",
				"af",
				"ud",
				"mand",
				"havde",
				"sagde"
			]),
			commonToday: /* @__PURE__ */ new Set(["kunde"])
		},
		joinedWords: {
			dividedAt: "letters",
			linkers: ["s", "e"],
			prefixes: /* @__PURE__ */ new Set([
				"u",
				"unn",
				"mis",
				"van",
				"be",
				"gjen",
				"sam",
				"bi"
			]),
			suffixes: /* @__PURE__ */ new Set(["het", "løs"]),
			linkingSAfter: [
				"ing",
				"het",
				"sjon",
				"dom",
				"else",
				"skap",
				"tet",
				"nad",
				"handel"
			],
			verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
			nounEndings: [
				"",
				"en",
				"et",
				"a",
				"er",
				"r",
				"ene",
				"ne",
				"e",
				"n"
			],
			nameGenitives: ["s"],
			namesLikeTwoWords: true,
			mostlyMissingFromTable: true,
			recordedSplits: true
		},
		separateParticles: {
			stand: "after the verb",
			particles: wordSet("av bort etter fast fra fram frem hjem igjen igjennom inn løs med ned om opp over på sammen til tilbake unna ut vekk"),
			mayStandBetween: wordSet("den ikke ikkje aldri også alltid bare jo nok vel"),
			alsoPrepositions: wordSet("av etter fra med om over på til")
		}
	},
	definitions: {
		nameOnWiktionary: "Norwegian Bokmål",
		secondNameOnWiktionary: {
			code: "nn",
			name: "Norwegian Nynorsk"
		},
		searchFindsForm: {
			value: "no",
			measured: "2026-11"
		},
		adjectives: "before the noun",
		nounLikeNumber: {
			noun: "tre",
			after: /(?<!\p{L})ei?t\s+(?:\p{L}+t\s+|lite\s+)?$/iu
		}
	}
});
// src/languages/polish.ts
const POLISH$1 = describe({
	code: "pl",
	offered: {
		name: "Polish",
		starterBook: {
			title: "Opowiadania z Global Storybooks",
			author: "African Storybook",
			file: "pl.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "Szybki brązowy lis przeskakuje nad leniwym psem.",
			words: ["lis", "pies"],
			wordsInSentence: ["lis", "psem"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 93,
			misleading: 2,
			measured: "2026-12-15"
		},
		phraseScore: "not checked"
	},
	writing: {
		commonWords: "i w nie się na z że do to jest jak a ale o co po tak od za był jego",
		headingWords: {
			chapter: ["rozdział"],
			part: ["część"]
		}
	},
	dictionaryForm: { declinedParticiples: {
		kinds: [{
			stem: /(?:ąc|[aeoiy]n|t)$/u,
			endings: [
				"a",
				"e",
				"ego",
				"emu",
				"ym",
				"ej",
				"ą",
				"ych",
				"ymi"
			],
			first: "y"
		}],
		verb: /[ćc]$/u
	} },
	definitions: {
		nameOnWiktionary: "Polish",
		searchFindsForm: {
			value: "no",
			measured: "2026-11"
		},
		adjectives: "before the noun"
	}
});
// src/languages/portuguese.ts
const PORTUGUESE$2 = describe({
	code: "pt",
	offered: {
		name: "Portuguese",
		starterBook: {
			title: "Histórias do Global Storybooks",
			author: "African Storybook",
			file: "pt.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "A rápida raposa marrom salta sobre o cão preguiçoso.",
			words: ["raposa", "cão"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 91,
			misleading: 4,
			measured: "2026-12-15"
		},
		phraseScore: {
			right: 84,
			misleading: 16,
			missed: 5,
			grammar: true,
			measured: "2026-12-16"
		},
		formExample: ["fomos", "ir"]
	},
	writing: {
		commonWords: "o a os as de que e um uma não do da em para com se por mais no na ao foi era seu sua",
		headingWords: {
			chapter: ["capítulo", "capitulo"],
			part: ["parte"]
		},
		capitalsInLongNames: "yes"
	},
	words: {
		hyphenJoins: "no",
		smallWordsInNames: [
			"da",
			"do",
			"das",
			"dos",
			"de"
		],
		titlesWithFullStop: [
			"Sr",
			"Sra",
			"Dr"
		]
	},
	dictionaryForm: {
		joinedPronouns: {
			pronouns: [
				["lhes", "to them"],
				["lhe", "to him, to her, to you"],
				["nos", "us, to us"],
				["vos", "you all, to you all"],
				["los", "them"],
				["las", "them"],
				["nas", "them"],
				["me", "me, to me"],
				["te", "you, to you"],
				["se", "himself, herself, themselves"],
				["lo", "it, him"],
				["la", "it, her"],
				["no", "it, him"],
				["na", "it, her"],
				["os", "them"],
				["as", "them"],
				["o", "it, him"],
				["a", "it, her"]
			],
			withHyphen: true,
			takenOffForTheTable: false,
			infinitive: /(?:ar|er|ir|ôr|or)$/u
		},
		agreeingParticiples: {
			endings: [
				"a",
				"os",
				"as"
			],
			first: "o",
			isParticipleOf(word, reflexiveOrNot) {
				const verb = reflexiveOrNot.replace(/-se$/u, "");
				if (/ar$/u.test(verb)) return word === verb.replace(/ar$/u, "ado");
				return /(?:[ei]r|[oô]r)$/u.test(verb) && /[dts]o$/u.test(word) && word !== verb.slice(0, -2) + "o";
			}
		}
	},
	definitions: {
		nameOnWiktionary: "Portuguese",
		adjectives: "some before the noun",
		articleNotPronoun: "after a preposition"
	}
});
// src/languages/stress-marks.ts
/**
* The stress marks of Russian and Ukrainian learners' texts and dictionaries (молоко́, кни́га), combining acute and grave. Taken off with
* the word decomposed, so that ѐ and ѝ lose theirs too; й, ї and ё keep their own marks.
*/
const STRESS_MARKS = /[\u0300\u0301]/gu;
// src/languages/russian.ts
const RUSSIAN$1 = describe({
	code: "ru",
	offered: {
		name: "Russian",
		starterBook: {
			title: "Истории из Африки",
			author: "Африканская книга историй",
			file: "ru.epub",
			levels: [
				5,
				8,
				2,
				1,
				1
			]
		},
		sample: {
			sentence: "Быстрая коричневая лиса перепрыгивает через ленивую собаку.",
			words: ["лиса", "собака"],
			wordsInSentence: ["лиса", "собаку"],
			letters: "Аа"
		},
		definitionScore: {
			fit: 89,
			misleading: 4,
			measured: "2026-12-24"
		},
		phraseScore: {
			right: 99,
			misleading: 1,
			missed: 4,
			grammar: true,
			measured: "2026-12-15"
		}
	},
	writing: {
		savedSpelling: { marksLeftOut: {
			marks: STRESS_MARKS,
			name: "stress marks"
		} },
		commonWords: "no",
		alphabet: "Cyrillic",
		ownLetters: { letters: /[ыэёъ]/iu },
		headingWords: {
			chapter: ["глава"],
			part: ["часть"]
		}
	},
	words: { hyphenJoins: "yes" },
	dictionaryForm: {
		declinedParticiples: {
			kinds: [
				{
					stem: /[щш]$/u,
					endings: [
						"ая",
						"ее",
						"ие",
						"его",
						"ему",
						"им",
						"ем",
						"ей",
						"ую",
						"ею",
						"их",
						"ими"
					],
					first: "ий"
				},
				{
					stem: /[щш]$/u,
					endings: [
						"аяся",
						"ееся",
						"иеся",
						"егося",
						"емуся",
						"имся",
						"емся",
						"ейся",
						"уюся",
						"еюся",
						"ихся",
						"имися"
					],
					first: "ийся"
				},
				{
					stem: /(?:нн|т|[еио]м)$/u,
					endings: [
						"ая",
						"ое",
						"ые",
						"ого",
						"ому",
						"ым",
						"ом",
						"ой",
						"ую",
						"ою",
						"ых",
						"ыми"
					],
					first: "ый"
				},
				{
					stem: /[аеёия]н$/u,
					endings: [
						"",
						"а",
						"о",
						"ы"
					],
					first: "ный"
				},
				{
					stem: /(?:т|[еио]м)$/u,
					endings: [
						"",
						"а",
						"о",
						"ы"
					],
					first: "ый",
					shortest: 4
				}
			],
			verb: /(?:ть|ти|чь)(?:ся|сь)?$/u
		},
		nameEndings: [
			["ией", "ия"],
			[
				"ии",
				"ия",
				"ий"
			],
			[
				"ию",
				"ия",
				"ий"
			],
			[
				"ее",
				"ея",
				"ей"
			],
			[
				"ею",
				"ея",
				"ей"
			],
			["ой", "а"],
			[
				"ей",
				"я",
				"а"
			],
			[
				"ом",
				"",
				"о"
			],
			[
				"ем",
				"ь",
				"й",
				""
			],
			[
				"аю",
				"ай",
				"ая"
			],
			[
				"ае",
				"ай",
				"ая"
			],
			[
				"ю",
				"я",
				"ь",
				"й"
			],
			[
				"я",
				"й",
				"ь"
			],
			[
				"ы",
				"а",
				""
			],
			[
				"и",
				"а",
				"я",
				"ь"
			],
			[
				"е",
				"а",
				"",
				"ь"
			],
			[
				"у",
				"а",
				""
			],
			[
				"ва",
				"в",
				"во"
			],
			["а", ""]
		],
		otherSpellings: "without the dots of ё"
	},
	definitions: {
		nameOnWiktionary: "Russian",
		searchFindsForm: {
			value: "yes",
			measured: "2026-11"
		},
		adjectives: "before the noun"
	}
});
// src/languages/spanish.ts
const SPANISH$2 = describe({
	code: "es",
	offered: {
		name: "Spanish",
		starterBook: {
			title: "Cuentos de Global Storybooks",
			author: "African Storybook",
			file: "es.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "El veloz zorro marrón salta sobre el perro perezoso.",
			words: ["zorro", "perro"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 92,
			misleading: 3,
			measured: "2026-12-15"
		},
		phraseScore: {
			right: 87.5,
			misleading: 0,
			missed: 4.5,
			grammar: true,
			measured: "2026-12-17"
		},
		formExample: ["fuimos", "ir"]
	},
	writing: {
		commonWords: "el la los las de que y en un una por con para del se no su al lo como más pero sus le ya era muy",
		headingWords: {
			chapter: ["capítulo", "capitulo"],
			part: ["parte", "libro"]
		},
		capitalsInLongNames: "yes"
	},
	words: {
		joinedByApostrophe: "no",
		startWithApostrophe: "no",
		hyphenJoins: "no",
		smallWordsInNames: [
			"de",
			"del",
			"la",
			"las",
			"los"
		],
		titlesWithFullStop: [
			"Sr",
			"Sra",
			"Srta",
			"Sres",
			"Dr",
			"Dña",
			"Dn"
		]
	},
	dictionaryForm: { joinedPronouns: {
		pronouns: [
			["nos", "us, to us"],
			["les", "them, to them"],
			["las", "them"],
			["los", "them"],
			["os", "you all, to you all"],
			["le", "him, her, to him, to her"],
			["la", "it, her"],
			["lo", "it, him"],
			["me", "me, to me"],
			["te", "you, to you"],
			["se", "himself, herself, themselves"]
		],
		withHyphen: false,
		takenOffForTheTable: true,
		infinitive: /(?:ar|er|ir|ír)$/u
	} },
	definitions: {
		nameOnWiktionary: "Spanish",
		askForPageAtOnce: {
			value: "no",
			measured: "2026-11"
		},
		adjectives: "some before the noun",
		articleNotPronoun: "after a preposition"
	}
});
// src/languages/swedish.ts
const SWEDISH$2 = describe({
	code: "sv",
	offered: {
		name: "Swedish",
		starterBook: {
			title: "Berättelser från Global Storybooks",
			author: "African Storybook",
			file: "sv.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		sample: {
			sentence: "Den snabba bruna räven hoppar över den lata hunden.",
			words: ["räv", "hund"],
			wordsInSentence: ["räven", "hunden"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 94,
			misleading: 3,
			measured: "2026-12-24"
		},
		phraseScore: {
			right: 91,
			misleading: 9,
			missed: 5,
			grammar: true,
			measured: "2026-12-16"
		},
		formExample: ["gick", "gå"]
	},
	writing: {
		commonWords: "och att det som en är på av för med till den inte har de jag om var så han hon ett",
		headingWords: {
			chapter: ["kapitel"],
			part: ["del"]
		}
	},
	definitions: {
		nameOnWiktionary: "Swedish",
		adjectives: "before the noun"
	},
	dictionaryForm: {
		askedForAForm: "the table first",
		genitiveS: "in the table",
		joinedWords: {
			dividedAt: "letters",
			linkers: ["s", "e"],
			droppedVowels: ["e", "a"],
			prefixes: /* @__PURE__ */ new Set([
				"o",
				"und",
				"miss",
				"van",
				"be",
				"åter",
				"sam"
			]),
			suffixes: /* @__PURE__ */ new Set([
				"het",
				"lös",
				"skap"
			]),
			linkingSAfter: [
				"ing",
				"het",
				"tion",
				"dom",
				"else",
				"skap",
				"tet",
				"nad",
				"handel"
			],
			verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
			nounEndings: [
				"",
				"en",
				"et",
				"n",
				"t",
				"ar",
				"or",
				"er",
				"r",
				"arna",
				"orna",
				"erna",
				"na",
				"a"
			],
			nameGenitives: ["s"],
			namesLikeTwoWords: true,
			mostlyMissingFromTable: true
		},
		separateParticles: {
			stand: "after the verb",
			particles: wordSet("av bort efter emot fast fram från för hem ifrån igen ihop in iväg kvar med ner om på sönder till tillbaka undan upp ut åt över"),
			mayStandBetween: wordSet("den inte aldrig också alltid bara ju nog väl"),
			alsoPrepositions: wordSet("av efter emot från för med om på till åt över")
		}
	}
});
const THAI$1 = describe({
	code: "th",
	offered: {
		name: "Thai",
		starterBook: {
			title: "นิทานจากหลายประเทศ",
			author: "มูลนิธิเอเชีย",
			file: "th.epub",
			levels: [
				8,
				9,
				8,
				0,
				3
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "สุนัขจิ้งจอกสีน้ำตาลกระโดดข้ามสุนัขขี้เกียจ",
			words: ["สุนัขจิ้งจอก", "สุนัข"],
			letters: "ก"
		},
		definitionScore: {
			fit: 92,
			misleading: 4,
			measured: "2026-12-25"
		},
		phraseScore: "not checked"
	},
	writing: {
		savedSpelling: { letterInParts: {
			parts: /\u0E4D([\u0E48-\u0E4B]?)\u0E32/gu,
			whole: "$1ำ"
		} },
		bookFont: {
			family: "Noto Sans Thai Looped",
			sample: "ก"
		},
		spacesBetweenWords: "no",
		commonWords: "no",
		alphabet: "Thai",
		headingWords: {
			chapter: ["บทที่"],
			part: ["ภาคที่", "ภาค"]
		}
	},
	words: {
		joinedByApostrophe: "no",
		startWithApostrophe: "no",
		smallWordsInNames: "no",
		afterDividing: "join compounds",
		smallerWords: "the words in it",
		sentenceEndsWithSpace: "yes"
	},
	definitions: { nameOnWiktionary: "Thai" }
});
// src/languages/turkish.ts
const TURKISH$1 = describe({
	code: "tr",
	offered: {
		name: "Turkish",
		starterBook: {
			title: "Global Storybooks'tan Hikâyeler",
			author: "African Storybook",
			file: "tr.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "Hızlı kahverengi tilki tembel köpeğin üzerinden atlar.",
			words: ["tilki", "köpek"],
			wordsInSentence: ["tilki", "köpeğin"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 88,
			misleading: 3,
			measured: "2026-12-15"
		},
		phraseScore: "not checked"
	},
	writing: {
		savedSpelling: { caseLocale: "tr" },
		commonWords: "ve bir bu da de için ile ne çok gibi daha o ama var değil ben sen mi olan kadar",
		headingWords: {
			chapter: ["bölüm"],
			part: ["kısım"]
		}
	},
	dictionaryForm: {
		askedForAForm: "endings first",
		missingFromTable: "words with several endings"
	},
	definitions: {
		nameOnWiktionary: "Turkish",
		searchFindsForm: {
			value: "yes",
			measured: "2026-11"
		}
	}
});
// src/languages/ukrainian.ts
const UKRAINIAN$1 = describe({
	code: "uk",
	offered: {
		name: "Ukrainian",
		starterBook: {
			title: "Історії з Африки",
			author: "Африканська книга історій",
			file: "uk.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "Швидка руда лисиця перестрибує через ледачого собаку.",
			words: ["лисиця", "собака"],
			wordsInSentence: ["лисиця", "собаку"],
			letters: "Аа"
		},
		definitionScore: {
			fit: 84,
			misleading: 4,
			measured: "2026-12-24"
		},
		phraseScore: "not checked"
	},
	writing: {
		savedSpelling: { marksLeftOut: {
			marks: STRESS_MARKS,
			name: "stress marks"
		} },
		commonWords: "no",
		alphabet: "Cyrillic",
		ownLetters: { letters: /[іїєґ]/iu },
		headingWords: {
			chapter: ["розділ"],
			part: ["частина"]
		}
	},
	words: { hyphenJoins: "yes" },
	dictionaryForm: {
		declinedParticiples: {
			kinds: [{
				stem: /(?:[еая]н|т)$/u,
				endings: [
					"а",
					"е",
					"і",
					"ого",
					"ому",
					"им",
					"ім",
					"ої",
					"ій",
					"у",
					"ою",
					"их",
					"ими"
				],
				first: "ий"
			}],
			verb: /ти(?:ся|сь)?$/u
		},
		nameEndings: [
			["ією", "ія"],
			["еєю", "ея"],
			["ові", ""],
			[
				"еві",
				"ь",
				""
			],
			["єві", "й"],
			[
				"ії",
				"ія",
				"ій"
			],
			[
				"ію",
				"ія",
				"ій"
			],
			["ій", "ія"],
			[
				"еї",
				"ея",
				"ей"
			],
			[
				"зі",
				"га",
				"за",
				"з"
			],
			[
				"ці",
				"ка",
				"ця",
				"ць"
			],
			[
				"сі",
				"са",
				"с",
				"ха"
			],
			["ою", "а"],
			[
				"ею",
				"я",
				"а",
				"ея"
			],
			[
				"ом",
				"",
				"о"
			],
			[
				"ем",
				"ь",
				""
			],
			["єм", "й"],
			[
				"аю",
				"ай",
				"ая"
			],
			[
				"ю",
				"я",
				"ь",
				"й"
			],
			[
				"я",
				"й",
				"ь"
			],
			[
				"и",
				"а",
				""
			],
			[
				"і",
				"а",
				"",
				"ь"
			],
			[
				"лу",
				"ло",
				"л",
				"ла"
			],
			[
				"ку",
				"ка",
				"ко",
				"к"
			],
			[
				"у",
				"а",
				""
			],
			[
				"ла",
				"ло",
				"л"
			],
			[
				"ка",
				"ко",
				"к"
			],
			[
				"ва",
				"в",
				"во"
			],
			["а", ""]
		],
		missingFromTable: "verbs with -ся"
	},
	definitions: {
		nameOnWiktionary: "Ukrainian",
		adjectives: "before the noun"
	}
});
// src/languages/vietnamese.ts
const VIETNAMESE$1 = describe({
	code: "vi",
	offered: {
		name: "Vietnamese",
		starterBook: {
			title: "Truyện từ Global Storybooks",
			author: "African Storybook",
			file: "vi.epub",
			levels: [
				5,
				10,
				8,
				4,
				2
			]
		},
		fewBooksOnGutenberg: "yes",
		sample: {
			sentence: "Con cáo nâu nhanh nhẹn nhảy qua con chó lười.",
			words: ["cáo", "chó"],
			letters: "Aa"
		},
		definitionScore: {
			fit: 94,
			misleading: 3,
			measured: "2026-12-25"
		},
		phraseScore: {
			right: 79,
			misleading: 10,
			missed: 9.5,
			grammar: true,
			measured: "2026-12-17"
		}
	},
	writing: {
		commonWords: "và của là có không một những được người cho trong với các này đã khi như thì mà để",
		headingWords: {
			chapter: ["chương"],
			part: ["phần"]
		}
	},
	words: { afterDividing: "join syllables" },
	definitions: { nameOnWiktionary: "Vietnamese" }
});
// src/languages/others.ts
const rightToLeft = (code) => ({
	code,
	writing: { rightToLeft: "yes" }
});
const withoutSpaces = (code) => ({
	code,
	writing: { spacesBetweenWords: "no" }
});
/** Languages HiLight does not offer, but which a book may be in: what it needs to show the text well. */
const OTHER_LANGUAGES = [
	{
		code: "az",
		writing: { savedSpelling: { caseLocale: "az" } }
	},
	{
		code: "lb",
		writing: { nounsHaveCapitals: "yes" }
	},
	{
		code: "ca",
		words: { joinedByApostrophe: [
			"l",
			"d",
			"m",
			"t",
			"s",
			"n"
		] }
	},
	{
		code: "cs",
		writing: { headingWords: {
			chapter: ["kapitola"],
			part: []
		} }
	},
	{
		code: "hu",
		writing: { headingWords: {
			chapter: ["fejezet"],
			part: []
		} }
	},
	{
		code: "el",
		writing: { headingWords: {
			chapter: ["κεφάλαιο"],
			part: []
		} }
	},
	{
		code: "he",
		writing: {
			rightToLeft: "yes",
			headingWords: {
				chapter: ["פרק"],
				part: []
			}
		}
	},
	...[
		"fa",
		"ur",
		"yi",
		"ps",
		"ckb",
		"dv"
	].map(rightToLeft),
	...[
		"lo",
		"km",
		"my"
	].map(withoutSpaces)
];
// src/languages/primary-language.ts
/** Each language tag's primary subtag, kept: it is asked for once and more for every word shown. */
const primaryLanguages = /* @__PURE__ */ new Map();
/** The language's primary subtag, lower case: "pt-BR" → "pt". Every rule kept by language is looked up by this. */
function primaryLanguage(language) {
	let primary = primaryLanguages.get(language);
	if (primary === void 0) primaryLanguages.set(language, primary = language.toLowerCase().split(/[-_]/)[0] ?? "");
	return primary;
}
// src/languages/all.ts
/**
* The descriptions of the 23 languages HiLight offers, and the few facts it needs about others a book may be in. What
* matters only once a book is open is in reading/all.ts, so that the start page does not load it.
*/
/** In the order the app lists them. */
const OFFERED = [
	ENGLISH$1,
	SPANISH$2,
	FRENCH$2,
	GERMAN$1,
	ITALIAN$2,
	PORTUGUESE$2,
	KOREAN$1,
	JAPANESE$1,
	CHINESE$1,
	ARABIC$1,
	RUSSIAN$1,
	UKRAINIAN$1,
	HINDI$1,
	THAI$1,
	VIETNAMESE$1,
	TURKISH$1,
	INDONESIAN$1,
	POLISH$1,
	DUTCH$1,
	SWEDISH$2,
	NORWEGIAN$2,
	DANISH$2,
	FINNISH$1
];
/** Every language HiLight knows something about. */
const DESCRIBED = [...OTHER_LANGUAGES, ...OFFERED];
const DESCRIPTIONS$1 = new Map(DESCRIBED.map((description) => [description.code, description]));
/** What HiLight knows about a language ("pt-BR", "de"); undefined for one it knows nothing about. */
function descriptionOf(language) {
	return DESCRIPTIONS$1.get(primaryLanguage(language));
}
// src/languages/words.ts
/** Questions about how a language's text is divided into words, answered from its description. */
/** Whether a noun takes an -s that means "of" (Norwegian bestemors, "grandmother's"). */
const hasGenitiveS = (language) => {
	const genitiveS = descriptionOf(language)?.dictionaryForm?.genitiveS;
	return genitiveS === "in the table" || genitiveS === "not in the table";
};
// src/forms/compound-heads.ts
/**
* Compound nouns the table file has no row for, made from their last noun, in languages that write compounds as one
* word and inflect only the last part: Norwegian eselbarnet is a form of eselbarn, which takes barn's table (eselbarn,
* eselbarnet, eselbarn, eselbarna). A Scandinavian genitive (bestemors, honningguidens) is the form without its -s.
*
* The longest last part that is a noun is used, where the first part is a word of the table too (a form of one, or
* one with a joining -s or -e: landsvei, barnehage); each part has at least three letters. So a name that only ends
* in a noun (Simbegwire: wire) never finds one. Words that end in a noun but are no compound
* (kanskje: kan + skje "spoon"; alltid; allerede) are listed in the file (`unsplit`), as tools/build-paradigms-ordbank.py
* finds them with this same rule; the rule applies only where the file has that list.
*/
const FIRST = 3;
const LAST = 3;
function withCompoundHeads(language, table) {
	const unsplit = table.unsplit;
	if (!unsplit) return table;
	const genitive = hasGenitiveS(language);
	const isWord = (part) => table.lemmasOf(part).length > 0 || table.of(part).length > 0;
	const firstPart = (part) => isWord(part) || /[se]$/u.test(part) && part.length > FIRST && isWord(part.slice(0, -1));
	const nounsOf = (form) => table.lemmasOf(form).filter((lemma) => table.of(lemma).some((p) => p.kind === "noun"));
	const compoundOf = (form) => {
		if (unsplit.has(form)) return [];
		for (let start = FIRST; start <= form.length - LAST; start++) {
			if (!firstPart(form.slice(0, start))) continue;
			const heads = nounsOf(form.slice(start));
			if (heads.length > 0) return heads.map((head) => form.slice(0, start) + head);
		}
		return [];
	};
	const withoutS = (form) => genitive && form.length > LAST && form.endsWith("s") && !unsplit.has(form) ? form.slice(0, -1) : null;
	const compounded = {
		unsplit,
		of(word) {
			const own = table.of(word);
			if (own.length > 0 || unsplit.has(word)) return own;
			for (let start = FIRST; start <= word.length - LAST; start++) {
				if (!firstPart(word.slice(0, start))) continue;
				const nouns = table.of(word.slice(start)).filter((paradigm) => paradigm.kind === "noun");
				if (nouns.length > 0) return nouns.slice(0, 1).map((paradigm) => withFront$1(paradigm, word.slice(0, start), word));
			}
			return [];
		},
		lemmasOf(form) {
			const lower = form.toLowerCase();
			const own = table.lemmasOf(lower);
			if (own.length > 0) return own;
			const stem = withoutS(lower);
			const genitive = stem !== null ? nounsOf(stem) : [];
			if (genitive.length > 0) return genitive;
			const found = compoundOf(lower);
			return (found.length > 0 || stem === null ? found : compoundOf(stem)).filter((lemma) => compounded.of(lemma).some((p) => [...p.cells.keys()].some((cell) => spellingsOf(p, cell).some((f) => f === lower || f === stem))));
		}
	};
	return compounded;
}
function withFront$1(paradigm, front, word) {
	const others = paradigm.others && new Map([...paradigm.others].map(([name, forms]) => [name, forms.map((form) => front + form)]));
	return {
		...paradigm,
		word,
		cells: new Map([...paradigm.cells].map(([name, form]) => [name, front + form])),
		...others && { others }
	};
}
// src/forms/last-verb.ts
/**
* Verbs the table file has no row for, made from their last verb, in languages that conjugate only the verb at the
* end of a word. Korean 돌아가다 takes 가다's forms (갔다: 돌아갔다), 혼인하다 takes 하다's and 꼬부라지다 takes 지다's;
* Japanese 飛びまわる takes まわる's (まわった: 飛びまわった) and 抜きはじめる takes はじめる's. The longest last part with a
* verb row is used, and it is at least two letters (지다, こむ), so a word that only ends in the same letter never
* finds one.
*/
function withLastVerbs(language, table) {
	const verbLike = descriptionOf(language)?.dictionaryForm?.lastVerb;
	if (!(verbLike instanceof RegExp)) return table;
	return {
		of(word) {
			const own = table.of(word);
			if (own.length > 0 || !verbLike.test(word)) return own;
			const letters = [...word];
			for (let start = 1; start <= letters.length - 2; start++) {
				const head = letters.slice(start).join("");
				const verbs = table.of(head).filter((paradigm) => paradigm.kind === "verb");
				if (verbs.length > 0) return verbs.slice(0, 1).map((paradigm) => withFront(paradigm, letters.slice(0, start).join(""), word));
			}
			return [];
		},
		lemmasOf: (form) => table.lemmasOf(form)
	};
}
function withFront(paradigm, front, word) {
	return {
		...paradigm,
		word,
		cells: new Map([...paradigm.cells].map(([name, form]) => [name, front + form]))
	};
}
// src/browser-turns.ts
/**
* The browser's way to yield: scheduler.yield where there is one (the work
* goes on ahead of other tasks), else scheduler.postTask, else a message on
* a MessageChannel (a new task without setTimeout's 4 ms clamp), else setTimeout.
*/
function browserYield() {
	const scheduler = globalThis.scheduler;
	if (typeof scheduler?.yield === "function") return scheduler.yield();
	if (typeof scheduler?.postTask === "function") return scheduler.postTask(() => {}, { priority: "user-visible" });
	if (typeof MessageChannel === "function") return new Promise((resolve) => {
		const channel = new MessageChannel();
		channel.port1.onmessage = () => {
			channel.port1.close();
			resolve();
		};
		channel.port2.postMessage(null);
	});
	return new Promise((resolve) => setTimeout(resolve, 0));
}
/** Whether frames come: not in a page out of sight, nor in jsdom. */
function canWaitForFrames() {
	return typeof requestAnimationFrame === "function" && typeof document !== "undefined" && document.visibilityState !== "hidden";
}
/** Resolves at the start of the next frame, or after 100 ms when no frame comes (the tab went to the background). */
function nextFrame() {
	return new Promise((resolve) => {
		const fallback = setTimeout(resolve, 100);
		requestAnimationFrame(() => {
			clearTimeout(fallback);
			resolve();
		});
	});
}
// src/reader-pause.ts
let lastPress = 0;
try {
	const pressed = () => {
		lastPress = Date.now();
	};
	window.addEventListener("pointerdown", pressed, {
		capture: true,
		passive: true
	});
	window.addEventListener("keydown", pressed, {
		capture: true,
		passive: true
	});
} catch {}
/** The longest background work holds off at a time for a reader who keeps pressing, so that it is never starved. */
const MAX_MAKE_WAY_MS = 1e3;
/**
* For background work between two slices: resolves at once when no press came in the last MAKE_WAY_MS, else once
* none has come for that long, or after MAX_MAKE_WAY_MS at most.
*/
function makeWayForPresses() {
	if (Date.now() - lastPress >= 250) return null;
	const started = Date.now();
	return new Promise((resolve) => {
		const check = () => {
			const quietFor = Date.now() - lastPress;
			const waited = Date.now() - started;
			if (quietFor >= 250 || waited >= 1e3) resolve();
			else setTimeout(check, Math.min(250 - quietFor, MAX_MAKE_WAY_MS - waited));
		};
		setTimeout(check, 250 - (Date.now() - lastPress));
	});
}
// src/reader/slices.ts
/**
* Long work in slices: a list of steps run a few milliseconds at a time, with
* the browser given the main thread between slices, so that it can draw a
* frame and answer a tap. The work can be cancelled (a navigation made it
* stale) or finished at once (a caller needs the result now).
*/
/**
* A yield for sliced work that also leaves room for frames: browserYield between slices, but
* once `frameMs` have passed since the last frame, the next slice waits for a frame. (A yield
* alone lets the work go on ahead of the browser's drawing, which then comes rarely.)
*/
function frameYield(frameMs = 40, now) {
	const clock = now ? {
		now,
		last: now()
	} : sharedClock();
	return async () => {
		if (!now) await makeWayForPresses();
		if (canWaitForFrames() && clock.now() - clock.last >= frameMs) {
			await nextFrame();
			clock.last = clock.now();
			await browserYield();
		} else await browserYield();
	};
}
/** When a frame was last let through by any job on the browser's own clock (frameYield). */
let browserClock = null;
function sharedClock() {
	return browserClock ??= {
		now: () => performance.now(),
		last: performance.now()
	};
}
/**
* For a loop of background work over many small pieces (a book read word by word): `pause()` after each piece gives
* the browser the main thread (frameYield) once `budgetMs` have run since the last turn, and costs nothing before.
* A loop that only awaits between big pieces (a chapter) holds the page for as long as the biggest piece takes, which
* on a phone is a stutter in the reader's scrolling (12 Dec, a long Spanish book after reopening the app).
*/
function slicePauses(budgetMs = 12, clock) {
	const now = clock ?? (() => performance.now());
	const yieldTo = frameYield(void 0, clock);
	let started = now();
	return () => {
		if (now() - started < budgetMs) return;
		return yieldTo().then(() => {
			started = now();
		});
	};
}
// src/forms/form-hashes.ts
/**
* The index of every form in a language's tables (ParadigmTable.lemmasOf), kept as numbers: each form's hash beside
* the number of its dictionary word, grouped by hash. Made as a map from each form's text to a list of words, the
* Spanish index made about 290 MB of short-lived strings and lists in the first seconds after every book was opened,
* which Chrome gives back at once but Safari on iPhone holds for long after (20 Dec 2026: the long Spanish book that
* closed on Ane's iPhone). Here no form is ever written out: its hash is read from the letters of the table file, and
* the whole index is two arrays of numbers, about 9 MB for Spanish. A word found by hash is checked against its own
* forms before it is given, so two forms that share a hash never mix.
*/
/** Hashes are kept to 30 bits, small enough that Chrome keeps each as a plain number, never as an object of its own. */
const SMALL = 0x3fffffff;
const FNV_START = 18652613;
const FNV_PRIME = 16777619;
/** Hashes are grouped by their lowest bits, about this many forms a group. */
const FORMS_A_GROUP = 8;
/** Forms grouped between two chances to give the page a turn. */
const FORMS_A_STEP = 5e4;
/** Arabic vowel marks, superscript alef and tatweel (as ARABIC_MARKS): left out of a form's key. */
function isArabicMark(code) {
	return code >= 1611 && code <= 1618 || code === 1648 || code === 1600;
}
const lowerOfLetter = /* @__PURE__ */ new Map();
/**
* Adds one letter to a hash as the form's key has it (paradigms.ts indexKey): in lower case, without Arabic marks.
* Letter by letter lower case is the same as the whole form's for every language with a table file (the tests read
* every form of each to prove it).
*/
function hashLetter(hash, code) {
	if (code < 128) return Math.imul(hash ^ (code >= 65 && code <= 90 ? code + 32 : code), FNV_PRIME) & SMALL;
	if (isArabicMark(code)) return hash;
	let lower = lowerOfLetter.get(code);
	if (lower === void 0) {
		lower = String.fromCharCode(code).toLowerCase();
		lowerOfLetter.set(code, lower);
	}
	for (let i = 0; i < lower.length; i++) {
		const one = lower.charCodeAt(i);
		if (!isArabicMark(one)) hash = Math.imul(hash ^ one, FNV_PRIME) & SMALL;
	}
	return hash;
}
/** Adds the letters of `text` from `start` to `end` to a hash. */
function hashLetters(hash, text, start, end) {
	for (let i = start; i < end; i++) hash = hashLetter(hash, text.charCodeAt(i));
	return hash;
}
/** A form's hash, as the index keeps it. */
function hashOfForm(form) {
	return hashLetters(FNV_START, form, 0, form.length);
}
const HASH_START = FNV_START;
/** The pairs of form hash and word number, gathered in the order of the words, then grouped by hash. */
var FormHashes = class {
	hashes = /* @__PURE__ */ new Uint32Array(65536);
	words = /* @__PURE__ */ new Uint32Array(65536);
	count = 0;
	/** Where each group starts in the grouped arrays, once grouped. */
	groups = null;
	mask = 0;
	add(hash, word) {
		if (this.count === this.hashes.length) {
			this.hashes = grown(this.hashes);
			this.words = grown(this.words);
		}
		this.hashes[this.count] = hash;
		this.words[this.count] = word;
		this.count++;
	}
	/** Groups the pairs by hash, keeping each group in the order of the words, stopping every few thousand pairs. */
	*groupSteps() {
		let size = 1;
		while (size * FORMS_A_GROUP < this.count) size <<= 1;
		const mask = size - 1;
		const starts = new Uint32Array(size + 1);
		for (let i = 0; i < this.count; i++) {
			starts[(this.hashes[i] & mask) + 1]++;
			if (i % FORMS_A_STEP === 49999) yield;
		}
		for (let g = 0; g < size; g++) starts[g + 1] += starts[g];
		const next = starts.slice(0, size);
		const hashes = new Uint32Array(this.count);
		const words = new Uint32Array(this.count);
		for (let i = 0; i < this.count; i++) {
			const at = next[this.hashes[i] & mask]++;
			hashes[at] = this.hashes[i];
			words[at] = this.words[i];
			if (i % FORMS_A_STEP === 49999) yield;
		}
		this.hashes = hashes;
		this.words = words;
		this.groups = starts;
		this.mask = mask;
	}
	/** The numbers of the words with a form of this hash, each once, in the order of the words. Grouped first. */
	wordsOf(hash) {
		const groups = this.groups;
		if (!groups) return [];
		const group = hash & this.mask;
		const found = [];
		for (let i = groups[group]; i < groups[group + 1]; i++) {
			if (this.hashes[i] !== hash) continue;
			const word = this.words[i];
			if (found[found.length - 1] !== word) found.push(word);
		}
		return found;
	}
};
function grown(array) {
	const bigger = new Uint32Array(array.length * 2);
	bigger.set(array);
	return bigger;
}
new RegExp(/[’ʼ]|(?<=\p{L})‘(?=\p{L})/u.source, "gu");
// src/stored-versions.ts
/**
* When something HiLight keeps on the reader's device is out of date.
*
* What was worked out once is kept, so that it need not be worked out again: a word's definitions, a book split into
* words. A change to how it is worked out never reaches what is kept already, unless its number here goes up: the kept
* copy is then worked out again. From 10 to 18 December 2026 the number for definitions was forgotten through a week of
* corrections, and no reader saw them for a word they had looked up before.
*
* Every such number is in this file. tests/guards/stored-versions.test.ts works each thing out for samples, and fails
* when the result has changed and the number has not.
*/
/** Raised with a change to how a dictionary's page is read or a word is looked up, or to the shape of an entry. */
const DEFINITIONS = 22;
/** The oldest definitions still shown while a fresh copy is looked up in the background; older ones are deleted. */
const OLDEST_DEFINITIONS_SHOWN = 6;
/** The key a word's definitions from Wiktionary are kept under. The first ones had no number. */
const wiktionarySource = (version) => version === 1 ? "wiktionary" : `wiktionary:${version}`;
const versions = (from, before) => Array.from({ length: before - from }, (_, i) => from + i);
wiktionarySource(DEFINITIONS);
versions(OLDEST_DEFINITIONS_SHOWN, DEFINITIONS).map(wiktionarySource);
versions(1, OLDEST_DEFINITIONS_SHOWN).map(wiktionarySource);
// src/forms/paradigms.ts
/**
* The labelled form tables of Other forms (story VT15): per dictionary word, its forms in the cells of the table
* learners know from grammar books (built by tools/build-paradigms.py from Wiktionary's own tables). A language's
* file is fetched only when Other forms is first opened, and kept for the session; the browser's cache keeps it
* after that, as it keeps the rest of the site.
*/
/** Lines read between two chances to give the page a turn (parseParadigmsInSlices). */
const LINES_A_STEP = 500;
/** Words indexed between two chances to give the page a turn (the index of every form, lemmasOf). */
const WORDS_A_STEP = 100;
const GENDERS = /* @__PURE__ */ new Set([
	"m",
	"f",
	"n",
	"c",
	"mf",
	"mn"
]);
/**
* As parseParadigms, giving the browser a turn every few milliseconds, with the index of every form (lemmasOf) made
* too, so that no word panel has to make it while the reader waits: made on first use, the Spanish one held a phone
* for 3 s at the first Next word after opening, and Ane's iPhone for longer (13 Dec).
*/
async function parseParadigmsInSlices(text) {
	const steps = readParadigms(text);
	const pause = slicePauses();
	let read = null;
	for (;;) {
		const step = steps.next();
		if (step.done) {
			read = step.value;
			break;
		}
		await pause();
	}
	for (const index = read.indexSteps(); !index.next().done;) await pause();
	return read.table;
}
/** The reading, stopping every LINES_A_STEP lines so that a caller can give the page a turn. */
function* readParadigms(text) {
	const cellsOf = /* @__PURE__ */ new Map();
	const lines = /* @__PURE__ */ new Map();
	const capitalised = /* @__PURE__ */ new Map();
	let unsplit = null;
	let count = 0;
	for (let start = 0; start < text.length;) {
		let end = text.indexOf("\n", start);
		if (end < 0) end = text.length;
		const line = text.slice(start, end);
		start = end + 1;
		if (++count % LINES_A_STEP === 0) yield;
		if (line.startsWith("!unsplit ")) {
			unsplit ??= /* @__PURE__ */ new Set();
			for (const word of line.slice(9).split(" ")) if (word) unsplit.add(word);
			continue;
		}
		if (line === "" || line.startsWith("#")) continue;
		if (line.startsWith("@")) {
			const [kind, ...cells] = line.slice(1).split(" ");
			if (kind) cellsOf.set(kind, cells);
			continue;
		}
		const tab = line.indexOf("	");
		if (tab <= 0) continue;
		const spelled = line.slice(0, tab);
		const word = isArabic(spelled) ? spelled.replace(ARABIC_MARKS, "") : spelled;
		const list = lines.get(word);
		if (list) list.push(line);
		else lines.set(word, [line]);
		const lower = word.toLowerCase();
		if (lower !== word && !capitalised.has(lower)) capitalised.set(lower, word);
	}
	const linesOf = (word) => lines.get(word) ?? lines.get(capitalised.get(word) ?? "") ?? [];
	let index = null;
	let indexed = false;
	/** Every form of every word, as a hash of its key, to the number of its dictionary word (form-hashes.ts). */
	function* indexSteps() {
		if (index) return;
		const made = new FormHashes();
		index = made;
		let id = 0;
		for (const wordLines of lines.values()) {
			if (id % WORDS_A_STEP === 99) yield;
			for (const line of wordLines) hashFormsOfLine(line, id, made);
			id++;
		}
		yield* made.groupSteps();
		indexed = true;
	}
	/** Adds the hash of each form a table line has to the index, as `of` reads the line. */
	function hashFormsOfLine(line, id, into) {
		const kindStart = line.indexOf("	") + 1;
		const formsStart = line.indexOf("	", kindStart) + 1;
		if (formsStart === 0) return;
		const kind = line.slice(kindStart, formsStart - 1);
		const names = cellsOf.get(kind);
		if (!names || !isKind(kind)) return;
		let formsEnd = line.indexOf("	", formsStart);
		if (formsEnd < 0) formsEnd = line.length;
		if (formsEnd === formsStart) return;
		const spelledEnd = kindStart - 1;
		for (let cell = 0, start = formsStart; start <= formsEnd; cell++) {
			let end = line.indexOf(" ", start);
			if (end < 0 || end > formsEnd) end = formsEnd;
			if (names[cell]) hashCell(line, spelledEnd, start, end, id, into);
			start = end + 1;
		}
	}
	const words = () => [...lines.keys()];
	let wordList = null;
	return {
		table: {
			of(word) {
				return linesOf(word).flatMap((line) => {
					const [spelled = word, kind, forms, gender] = line.split("	");
					const names = kind ? cellsOf.get(kind) : void 0;
					if (!names || !forms || !isKind(kind)) return [];
					const cells = /* @__PURE__ */ new Map();
					const others = /* @__PURE__ */ new Map();
					forms.split(" ").forEach((code, i) => {
						const name = names[i];
						const [form = null, ...rest] = code.split("/").map((one) => decode(one, spelled));
						if (form === null || !name) return;
						cells.set(name, form);
						const more = rest.filter((other) => other !== null);
						if (more.length > 0) others.set(name, more);
					});
					return [{
						word: spelled,
						kind,
						cells,
						...others.size > 0 && { others },
						...isGender(gender) && { gender }
					}];
				});
			},
			lemmasOf(form) {
				if (!indexed) for (const steps = indexSteps(); !steps.next().done;);
				const key = indexKey(form);
				wordList ??= words();
				const list = wordList;
				return index.wordsOf(hashOfForm(key)).map((id) => list[id]).filter((word) => (lines.get(word) ?? []).some((line) => hasForm(line, word, key)));
			},
			...unsplit && { unsplit }
		},
		indexSteps
	};
}
/** A cell's spellings, the most used first; empty when the cell has no form. */
function spellingsOf(paradigm, cell) {
	const form = paradigm.cells.get(cell);
	return form === void 0 ? [] : [form, ...paradigm.others?.get(cell) ?? []];
}
/**
* How a form is found: in lower case, and without Arabic vowel marks. Arabic tables keep the marks, so that they show how
* each form is said (كَتَبْتُ), while books mostly print the letters alone (كتبت) and the app keys words without them.
*/
function indexKey(form) {
	return form.toLowerCase().replace(ARABIC_MARKS, "");
}
/** Whether a line's word is Arabic, by its first letter: the other languages' lines are read without a look for marks. */
function isArabic(word) {
	const code = word.charCodeAt(0);
	return code >= 1536 && code <= 1791;
}
function isGender(gender) {
	return gender !== void 0 && GENDERS.has(gender);
}
function isKind(kind) {
	return kind === "verb" || kind === "noun" || kind === "adj" || kind === "pron" || kind === "art";
}
/** Adds the hash of each spelling of one cell ("4a/4en") to the index; none when its first spelling has no form, as in `of`. */
function hashCell(line, spelledEnd, start, end, id, into) {
	for (let from = start, first = true; from <= end; first = false) {
		let to = line.indexOf("/", from);
		if (to < 0 || to > end) to = end;
		const hash = hashOfCode(line, spelledEnd, from, to);
		if (hash === null && first) return;
		if (hash !== null) into.add(hash, id);
		from = to + 1;
	}
}
/** The hash of the form one spelling's code makes (as decode does), read from the line itself; null when it makes none. */
function hashOfCode(line, spelledEnd, from, to) {
	if (to === from) return null;
	const first = line.charCodeAt(from);
	if (first === EQUALS && to === from + 1) return hashLetters(HASH_START, line, 0, spelledEnd);
	let digits = from;
	let kept = 0;
	for (let code = first; code >= ZERO && code <= NINE && digits < to; code = line.charCodeAt(++digits)) kept = kept * 10 + code - ZERO;
	if (digits === from) return null;
	return hashLetters(hashLetters(HASH_START, line, 0, Math.min(kept, spelledEnd)), line, digits, to);
}
/** Whether one of a word's table lines has a form with this key (a check of a word found by the form's hash). */
function hasForm(line, word, key) {
	const [spelled = word, , forms = ""] = line.split("	");
	return forms.split(" ").some((code) => {
		const spellings = code.split("/").map((one) => decode(one, spelled));
		return spellings[0] !== null && spellings.some((form) => form !== null && indexKey(form) === key);
	});
}
const EQUALS = 61;
const ZERO = 48;
const NINE = 57;
/** One spelling's code ("4a/4en" is two: senga and sengen). "-" none, "=" the word itself, else the number of the word's letters kept and the rest ("3go" from tener). */
function decode(code, word) {
	if (code === "-" || code === "") return null;
	if (code === "=") return word;
	const match = /^(\d+)(.*)$/su.exec(code);
	if (!match) return null;
	return word.slice(0, Number(match[1])) + match[2];
}
/** As languageParadigms, read in slices: for the app, which reads a file while the reader reads. */
async function languageParadigmsInSlices(language, text) {
	return withCompoundHeads(language, withLastVerbs(language, await parseParadigmsInSlices(text)));
}
const loaded = /* @__PURE__ */ new Map();
siteLists((language) => `forms/paradigms.${language}.txt.gz`, async (text, language) => {
	const table = await languageParadigmsInSlices(language, text);
	loaded.set(language, table);
	return table;
});
// src/languages/reading/most-languages.ts
/** The answers about phrases, a word's page and Practice that more than half of the languages share (see ../most-languages.ts). */
const MOST_LANGUAGES_READING = {
	phrases: {
		notThisPhrase: "not checked",
		patternEndsInsideWord: "no",
		participleAfterHelpingVerb: "not checked",
		commonestWords: "not checked",
		pronounForSeveral: "not checked",
		manyShortWords: "no"
	},
	wordPage: {
		besideTheWord: "not checked",
		saidTwice: "not checked",
		articles: "no",
		measureWords: "no",
		historyThroughCharacters: "no",
		familyWordsForYou: "not checked",
		wholeSentenceInPanel: "no"
	},
	practice: {
		chooseForm: "yes",
		wordsNeverChange: "no",
		infinitiveAsNoun: "no",
		nounsHaveGender: "yes"
	}
};
// src/languages/reading/describe.ts
/** The second half of a language's description: phrases, a word's page and Practice. */
const describeReading = (own) => withSharedAnswers(MOST_LANGUAGES_READING, own);
// src/languages/reading/arabic.ts
const ARABIC = describeReading({
	code: "ar",
	phrases: {
		grammarWords: wordSet(`
      في من إلى الى على عن مع عند لدى منذ حتى بين نحو دون
      و ف ب ل ك أن ان إن أو او ثم بل لكن لأن إذا اذا لو كي
      لا ما لم لن قد سوف
      هو هي هم هن هما أنا انا أنت انت نحن أنتم
      هذا هذه ذلك تلك هؤلاء أولئك الذي التي الذين اللذان اللتان
      كل بعض غير
      كان كانت كانوا يكون تكون
    `),
		commonestWords: wordSet(`
      قال يقول كان يكون جاء ذهب رأى أخذ جعل
      شيء يوم سنة رجل امرأة حياة عالم كبير صغير جديد أول كثير
    `),
		verbs: "not checked",
		expressionMatching: "not checked"
	},
	wordPage: {
		prefixesAndEndings: "not checked",
		besideTheWord: "root"
	},
	practice: { chooseForm: "not checked" }
});
// src/languages/reading/chinese.ts
const CHINESE = describeReading({
	code: "zh",
	phrases: {
		manyShortWords: "yes",
		verbs: "not checked",
		expressionMatching: "not checked",
		grammarWords: "not checked"
	},
	wordPage: {
		historyThroughCharacters: "as printed",
		measureWords: "yes",
		wholeSentenceInPanel: "yes",
		prefixesAndEndings: "not checked",
		saidTwice: "a little"
	},
	practice: {
		chooseForm: "no",
		wordsNeverChange: "yes",
		nounsHaveGender: "no"
	}
});
// src/languages/by-gender.ts
/** The article of each gender, for a language where the noun's spelling does not change it; null for a gender without one. */
const byGender = (articles) => (gender) => articles[gender] ?? null;
// src/languages/reflexive-pronouns.ts
/** The third person's pronoun, reflexive whatever the subject ("se", "sich"). */
const third = () => ({ persons: ["3s", "3p"] });
/** A pronoun that is reflexive only with this subject in its clause ("jeg er lei meg"). */
const person = (persons, subject, more = {}) => ({
	persons: [persons],
	subject,
	...more
});
// src/languages/never.ts
/** A pattern that no word fits, for a question whose answer is "none". */
const NEVER = /(?!)/u;
// src/languages/reading/danish.ts
const DANISH$1 = describeReading({
	code: "da",
	phrases: {
		participleAfterHelpingVerb: {
			have: /* @__PURE__ */ new Set(),
			reflexiveBe: NEVER,
			be: NEVER,
			afterBe: NEVER,
			participle: NEVER,
			nouns: /* @__PURE__ */ new Set(),
			state: {
				be: /^(?:er|var|bliver)$/u,
				followedBy: wordSet("og men eller nu for"),
				anyAdjective: true
			}
		},
		verbs: {
			verbSecond: true,
			infinitiveMarker: "at",
			infinitive: /[aeiouyæøå]$/u,
			subjects: [
				"jeg",
				"du",
				"han",
				"hun",
				"den",
				"det",
				"vi",
				"i",
				"de"
			],
			auxiliaries: [
				"have",
				"være",
				"blive"
			],
			reflexive: {
				pronouns: {
					sig: third(),
					mig: person("1s", "jeg"),
					dig: person("2s", "du"),
					os: person("1p", "vi"),
					jer: person("2p", "i")
				},
				dictionary: "sig",
				name: (verb) => `${verb} sig`,
				verbOf: () => null,
				helping: ["have"],
				between: []
			},
			not: ["ikke"]
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			reflexiveInAnyPerson: true
		},
		grammarWords: wordSet(`
      og i på til af for med som at det en et den de dem der her da nu om fra men så eller når end hvis fordi
      jeg du han hun vi mig dig ham hende os jer sig man
      min mit mine din dit dine sin sit sine hans hendes vores jeres deres dets dens
      er var været har havde haft bliver blev blevet kan kunne skal skulle vil ville må måtte ikke ved hos under over efter før uden mod
    `),
		notThisPhrase: {
			onlyAtEnd: /* @__PURE__ */ new Set(["få på"]),
			notAfter: { "for at": wordSet(`
          glad glade lykkelig lykkelige bange nervøs ked kendt ivrig ansvarlig stolt tak takke takker takkede
          mulighed muligheden muligheder risiko risikoen fare faren frygt frygten skræk angst chance chancen
          interesse ansvar ansvaret bevis garanti argument grundlag stedet sørge sørger sørgede sørget
          beskyldes beskyldt anklaget dømt sigtet tiltalt mistænkt straffet kritiseret
        `) },
			notBefore: {
				"tale ud": /* @__PURE__ */ new Set([
					"fra",
					"i",
					"på",
					"til"
				]),
				"i starten": /* @__PURE__ */ new Set(["af"]),
				"have ondt": /* @__PURE__ */ new Set(["af"])
			},
			onlyWithEarlier: { "i hegnet": wordSet("helt fuldstændig langt") },
			passive: {
				by: "af",
				helpers: wordSet("er var blev bliver blive blevet være været"),
				participle: /(et|t|d)$/u
			},
			verbsWithOtherFirstLetter: /* @__PURE__ */ new Set(["være"]),
			politeYou: "de"
		}
	},
	wordPage: {
		articles: {
			one: byGender({
				n: "et",
				c: "en"
			}),
			several: "no"
		},
		prefixesAndEndings: {
			"u-": "not",
			"gen-": "again",
			"-løs": "without",
			"-hed": "-ness",
			"-inde": "woman"
		}
	}
});
// src/languages/reading/dutch.ts
const DUTCH = describeReading({
	code: "nl",
	phrases: {
		pronounForSeveral: {
			pronouns: /* @__PURE__ */ new Set(["ze", "zij"]),
			subjects: /* @__PURE__ */ new Set([
				"ik",
				"jij",
				"je",
				"hij",
				"het",
				"we",
				"wij",
				"jullie",
				"u",
				"men"
			]),
			verbLast: /* @__PURE__ */ new Set([
				"dat",
				"omdat",
				"als",
				"of",
				"toen",
				"wanneer",
				"terwijl",
				"hoewel",
				"voordat",
				"nadat",
				"zodat",
				"totdat",
				"sinds",
				"zodra",
				"die",
				"wat",
				"waar"
			]),
			pluralBe: /* @__PURE__ */ new Set(["zijn"]),
			politeCapital: false
		},
		verbs: {
			verbSecond: true,
			infinitiveMarker: "te",
			infinitive: /en$|^(?:zijn|doen|gaan|slaan|staan|zien)$/u,
			subjects: [
				"ik",
				"jij",
				"je",
				"hij",
				"zij",
				"ze",
				"het",
				"wij",
				"we",
				"jullie",
				"u"
			],
			auxiliaries: [
				"hebben",
				"zijn",
				"worden"
			],
			reflexive: {
				pronouns: {
					zich: third(),
					me: person("1s", "ik"),
					mij: person("1s", "ik"),
					je: person("2s", "je"),
					ons: person("1p", "we")
				},
				dictionary: "zich",
				name: (verb) => `zich ${verb}`,
				verbOf: () => null,
				apart: true,
				helping: ["hebben"],
				between: []
			},
			not: ["niet"],
			verbLast: true
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			reflexiveInAnyPerson: true
		},
		grammarWords: wordSet(`
      de het een en of maar want dus dat die dit deze wat wie waar als dan in op aan van voor met door bij naar uit tot om over onder tegen zonder
      ik jij je hij zij ze wij we jullie u mij me hem haar ons hen hun zich men
      mijn jouw uw zijn onze ons
      is was ben bent waren heb hebt heeft had hadden word wordt werd kan kun kunt kunnen kon zal zou wil wilt moet mag niet er
    `),
		notThisPhrase: {
			mostlyLiteral: /^(?:het|'t)\s\p{L}+n$/iu,
			notBefore: { "het bekijken": /* @__PURE__ */ new Set(["van"]) }
		}
	},
	wordPage: {
		articles: {
			one: byGender({
				n: "het",
				m: "de",
				f: "de",
				c: "de"
			}),
			several: byGender({
				m: "de",
				f: "de",
				n: "de",
				c: "de"
			})
		},
		prefixesAndEndings: {
			"on-": "not",
			"her-": "again",
			"-loos": "without",
			"-heid": "-ness",
			"-tje": "small",
			"-je": "small"
		}
	}
});
// src/languages/reading/english.ts
const ENGLISH = describeReading({
	code: "en",
	phrases: {
		expressionMatching: {
			anyFormOfFirstWord: true,
			onlyVerbsInAnyForm: true,
			verbFormsFromSpelling: true,
			noVerbAfter: [...[
				"the",
				"a",
				"an",
				"my",
				"your",
				"his",
				"its",
				"our",
				"their",
				"this",
				"these",
				"those",
				"every",
				"each",
				"another",
				"some",
				"any"
			], ...[
				"of",
				"in",
				"on",
				"at",
				"for",
				"with",
				"from",
				"by",
				"about",
				"into",
				"over",
				"under",
				"through",
				"without",
				"upon"
			]]
		},
		grammarWords: wordSet(`
      a an the and or but nor so if as at by for from in into of off on onto out over to up with without about
      i you he she it we they me him her us them my your his its our their this that these those
      is am are was were be been being have has had do does did will would shall should can could may might must
      not no also very just than then there here what which who whom whose when where why how
    `),
		commonestWords: wordSet(`
      say go get make know think take see come want look use find give tell work call
      thing time day year man woman life world way good new first last long great little own other old big
    `),
		verbs: "not checked",
		notThisPhrase: {
			verbAfterPreposition: { ending: /ing$/iu },
			notAfter: {
				"hold on": /* @__PURE__ */ new Set([
					"is",
					"are",
					"was",
					"were",
					"be",
					"been",
					"being"
				]),
				"result in": /* @__PURE__ */ new Set([
					"the",
					"a",
					"this",
					"that",
					"good",
					"great",
					"bad",
					"best",
					"first",
					"final",
					"last"
				]),
				"inside of": /* @__PURE__ */ new Set(["the", "an"]),
				"in confidence": /* @__PURE__ */ new Set([
					"decrease",
					"increase",
					"drop",
					"rise",
					"fall",
					"loss",
					"lack",
					"crisis",
					"boost",
					"growth",
					"decline"
				]),
				"provided that": /* @__PURE__ */ new Set([
					"be",
					"been",
					"is",
					"are",
					"was",
					"were"
				])
			},
			notBefore: {
				"in a way": /* @__PURE__ */ new Set([
					"i",
					"you",
					"he",
					"she",
					"it",
					"we",
					"they",
					"that",
					"which",
					"to",
					"no",
					"of"
				]),
				"at a time": /* @__PURE__ */ new Set([
					"of",
					"when",
					"where",
					"that",
					"in"
				]),
				"not one": /* @__PURE__ */ new Set(["of"]),
				"look out": /* @__PURE__ */ new Set([
					"of",
					"over",
					"across",
					"at",
					"on",
					"onto",
					"through",
					"from"
				]),
				"put in": /* @__PURE__ */ new Set(["place"])
			},
			onlyAtEnd: /* @__PURE__ */ new Set(["for the best", "of its own"])
		}
	},
	wordPage: { prefixesAndEndings: {
		"un-": "not",
		"re-": "again",
		"-less": "without",
		"-ness": "-ness",
		"-ful": "full of"
	} },
	practice: { nounsHaveGender: "no" }
});
// src/languages/reading/finnish.ts
const FINNISH = describeReading({
	code: "fi",
	phrases: {
		expressionMatching: { anyFormOfFirstWord: true },
		verbs: "not checked",
		grammarWords: "not checked"
	},
	wordPage: { prefixesAndEndings: {
		"-ton": "without",
		"-tön": "without"
	} },
	practice: { nounsHaveGender: "no" }
});
// src/languages/reading/french.ts
/** A vowel, or an h: the article is then written l’ (l’eau, l’homme). */
const VOWEL_START$1 = /^[aeiouàâäéèêëîïôöùûüœæhAEIOUÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆH]/;
const frenchArticle = (gender, word) => byGender(VOWEL_START$1.test(word) ? {
	m: "l’",
	f: "l’"
} : {
	m: "le",
	f: "la"
})(gender, word);
const FRENCH$1 = describeReading({
	code: "fr",
	phrases: {
		verbs: {
			infinitive: /(?:er|ir|re)$/u,
			subjects: [
				"je",
				"j'",
				"tu",
				"il",
				"elle",
				"on",
				"nous",
				"vous",
				"ils",
				"elles"
			],
			auxiliaries: ["avoir", "être"],
			reflexive: {
				pronouns: {
					se: third(),
					"s'": third(),
					me: person("1s", "je"),
					"m'": person("1s", "je"),
					te: person("2s", "tu"),
					"t'": person("2s", "tu"),
					nous: person("1p", "nous", { doubled: true }),
					vous: person("2p", "vous", { doubled: true })
				},
				dictionary: "se",
				name: (verb) => /^[aeiouhâéèêîôû]/iu.test(verb) ? `s'${verb}` : `se ${verb}`,
				verbOf: () => null,
				apart: true,
				helping: ["être"],
				between: [
					"le",
					"la",
					"les",
					"l'",
					"en",
					"y"
				]
			}
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			twoWordsAsPrinted: true,
			onlyVerbsInAnyForm: true,
			reflexiveVerbs: true
		},
		participleAfterHelpingVerb: {
			have: new Set("ai as a avons avez ont avais avait avions aviez avaient eut eurent aurai aura auront aie ait aient aurais aurait auraient ayant".split(" ")),
			reflexiveBe: /^[mts]e? (?:suis|es|est|sont|étais|était|étaient|fut|furent|sera|seront|soit|soient|serait|seraient)$/u,
			be: /^(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|fut|furent|sera|seront|soit|soient|serait|seraient|être)$/u,
			adverbsBetween: new Set("déjà vite bien souvent enfin jamais toujours encore presque pas plus aussi".split(" ")),
			afterBe: /^(?:allé|(?:r)?entré|(?:res)?sorti|(?:re|de|par)?venu|(?:re)?parti|arrivé|(?:re)?monté|(?:re)?descendu|(?:re)?tombé|né)e?s?$/u,
			participle: /(?:[éiu]e?s?|(?:[aiuo]i?|r|in)te?s?|[iuo]s(?:es?)?)$/u,
			nouns: /* @__PURE__ */ new Set(["envie"]),
			state: {
				be: /^(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient)$/u,
				followedBy: /* @__PURE__ */ new Set([
					"et",
					"mais",
					"ou",
					"aujourd",
					"maintenant",
					"parce"
				])
			}
		},
		grammarWords: wordSet(`
      à au aux de du des en dans par pour sur sous sans avec chez vers entre contre depuis pendant avant après
      le la les un une l d j m n s t c qu
      et ou mais donc or ni car que qui quoi dont où si comme quand lorsque puisque
      je tu il elle on nous vous ils elles me te se lui leur leurs eux moi toi soi y
      mon ma mes ton ta tes son sa ses notre nos votre vos
      ce cet cette ces ceci cela ça
      ne pas plus très aussi déjà encore bien
      ai as a avons avez ont avait avaient est suis es sommes êtes sont était étaient
    `),
		commonestWords: wordSet(`
      être avoir faire dire aller voir savoir pouvoir vouloir venir prendre donner
      chose fois temps jour an année homme femme vie monde bon grand petit nouveau premier autre même tout
    `),
		notThisPhrase: {
			exclamationNotBefore: /* @__PURE__ */ new Set([
				"de",
				"d'",
				"du",
				"des"
			]),
			onlyAtStart: /* @__PURE__ */ new Set(["dans un sens"]),
			notAfter: {
				"nombre de": wordSet("grand certain petit le bon faible même ce"),
				"autant dire": wordSet("pour"),
				"en vue": wordSet("très plus")
			},
			verbAfterPreposition: {
				preposition: "en",
				ending: /ant$/u
			}
		}
	},
	wordPage: {
		articles: {
			one: frenchArticle,
			several: byGender({
				m: "les",
				f: "les"
			})
		},
		prefixesAndEndings: {
			"re-": "again",
			"dé-": "reverse",
			"mal-": "badly",
			"sous-": "under",
			"pré-": "before",
			"-ette": "small"
		}
	},
	practice: { infinitiveAsNoun: "yes" }
});
// src/languages/reading/german.ts
const GERMAN = describeReading({
	code: "de",
	phrases: {
		pronounForSeveral: {
			pronouns: /* @__PURE__ */ new Set(["sie"]),
			subjects: /* @__PURE__ */ new Set([
				"ich",
				"du",
				"er",
				"es",
				"wir",
				"ihr",
				"man"
			]),
			verbLast: /* @__PURE__ */ new Set([
				"dass",
				"daß",
				"weil",
				"wenn",
				"ob",
				"als",
				"obwohl",
				"bevor",
				"nachdem",
				"damit",
				"während",
				"bis",
				"seit",
				"seitdem",
				"falls",
				"sobald",
				"solange",
				"da",
				"wie",
				"wo",
				"der",
				"die",
				"das",
				"den",
				"dem",
				"denen",
				"dessen",
				"deren",
				"was",
				"welche",
				"welcher",
				"welches",
				"welchen",
				"welchem"
			]),
			pluralBe: /* @__PURE__ */ new Set(["sind", "seien"]),
			politeCapital: true
		},
		verbs: {
			verbSecond: true,
			infinitiveMarker: "zu",
			infinitive: /(?:en|ern|eln)$|^(?:sein|tun)$/u,
			subjects: [
				"ich",
				"du",
				"er",
				"sie",
				"es",
				"wir",
				"ihr"
			],
			auxiliaries: [
				"haben",
				"sein",
				"werden"
			],
			reflexive: {
				pronouns: {
					sich: third(),
					mich: person("1s", "ich"),
					mir: person("1s", "ich"),
					dich: person("2s", "du"),
					dir: person("2s", "du"),
					uns: person("1p", "wir"),
					euch: person("2p", "ihr")
				},
				dictionary: "sich",
				name: (verb) => `sich ${verb}`,
				verbOf: () => null,
				apart: true,
				helping: ["haben"],
				between: []
			},
			not: ["nicht"],
			verbLast: true
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			onlyVerbsInAnyForm: true,
			reflexiveInAnyPerson: true
		},
		grammarWords: wordSet(`
      der die das den dem des ein eine einen einem einer eines
      und oder aber denn sondern dass ob wenn als wie weil da damit
      an auf aus bei bis durch für gegen hinter in im ins mit nach ohne seit über um unter von vom vor zu zum zur zwischen
      ich du er sie es wir ihr mich dich sich uns euch mir dir ihm ihn ihnen
      mein meine dein deine sein seine ihre unser unsere euer eure
      nicht auch noch schon sehr nur so dann hier dort
      ist bin bist sind seid war waren hat habe hast haben hatte hatten wird werden wurde wurden kann können muss müssen soll will
    `),
		commonestWords: wordSet(`
      sein haben werden sagen gehen kommen sehen machen geben wissen können
      Ding Mal Zeit Tag Jahr Mann Frau Leben Welt gut groß klein neu erst ander viel
    `),
		notThisPhrase: {
			passive: {
				by: "von",
				helpers: wordSet("ist sind bin bist seid war waren wird werden wurde wurden worden sein gewesen"),
				participle: /^(ge|be|er|ver|zer|ent|emp|miss).*(t|en)$/u
			},
			notWithCapital: { "ein paar": "Paar" },
			politeYou: "sie",
			particleEndsClause: true
		}
	},
	wordPage: {
		articles: {
			one: byGender({
				m: "der",
				f: "die",
				n: "das"
			}),
			several: byGender({
				m: "die",
				f: "die",
				n: "die"
			})
		},
		prefixesAndEndings: {
			"un-": "not",
			"zurück-": "back",
			"wieder-": "again",
			"vor-": "before",
			"nach-": "after",
			"aus-": "out",
			"mit-": "with",
			"über-": "over",
			"unter-": "under",
			"-los": "without",
			"-bar": "-able",
			"-heit": "-ness",
			"-keit": "-ness",
			"-chen": "small",
			"-lein": "small",
			"-in": "woman",
			"-schaft": "-ship"
		},
		besideTheWord: "plural"
	}
});
const HINDI = describeReading({
	code: "hi",
	phrases: {
		notThisPhrase: {
			onlyAtStart: /* @__PURE__ */ new Set(["कहते हैं"]),
			notBefore: { "कोई बात नहीं": /* @__PURE__ */ new Set([
				"करना",
				"करनी",
				"करते",
				"करता",
				"करती",
				"की",
				"करेंगे",
				"करेगा",
				"करूँगा"
			]) }
		},
		verbs: "not checked",
		expressionMatching: {
			anyFormOfLastVerb: /\p{L}\p{M}* [\p{L}\p{M}]+ना$/u,
			lastVerbOnlyBefore: { "की": /* @__PURE__ */ new Set([
				"और",
				"लेकिन",
				"क्योंकि",
				"कि",
				"तो",
				"पर",
				"जब",
				"ताकि",
				"है",
				"हैं",
				"थी",
				"थीं",
				"हो",
				"होगी",
				"गई",
				"गयी",
				"गईं",
				"जा",
				"जाती",
				"जाए",
				"जाएगी",
				"जानी"
			]) }
		},
		grammarWords: "not checked"
	},
	wordPage: { prefixesAndEndings: "not checked" }
});
// src/languages/reading/indonesian.ts
const INDONESIAN = describeReading({
	code: "id",
	phrases: {
		verbs: "not checked",
		expressionMatching: "not checked",
		grammarWords: "not checked"
	},
	wordPage: {
		measureWords: "not checked",
		prefixesAndEndings: {
			"ber-": "having, doing",
			"ter-": "most; done by chance",
			"se-": "one, the same",
			"tak-": "not"
		}
	},
	practice: {
		chooseForm: "no",
		wordsNeverChange: "yes",
		nounsHaveGender: "no"
	}
});
// src/languages/reading/italian.ts
/** The sounds that take lo, not il: lo specchio, lo zio, lo gnomo, lo psicologo. */
const TAKES_LO = /^(?:s[^aeiou]|z|gn|ps|x|y)/iu;
const VOWEL_START = /^[aeiou]/iu;
function italianArticle(gender, word) {
	if (VOWEL_START.test(word)) return byGender({
		m: "l’",
		f: "l’"
	})(gender, word);
	return byGender({
		m: TAKES_LO.test(word) ? "lo" : "il",
		f: "la"
	})(gender, word);
}
const italianPluralArticle = (gender, word) => byGender({
	m: VOWEL_START.test(word) || TAKES_LO.test(word) ? "gli" : "i",
	f: "le"
})(gender, word);
const ITALIAN$1 = describeReading({
	code: "it",
	phrases: {
		verbs: {
			infinitive: /(?:are|ere|ire|rre)$/u,
			subjects: [
				"io",
				"tu",
				"lui",
				"lei",
				"noi",
				"voi",
				"loro"
			],
			auxiliaries: ["avere", "essere"],
			reflexive: {
				pronouns: {
					si: third(),
					mi: person("1s", "io"),
					ti: person("2s", "tu"),
					ci: person("1p", "noi"),
					vi: person("2p", "voi"),
					se: {
						persons: ["3s", "3p"],
						pairedOnly: true
					},
					me: person("1s", "io", { pairedOnly: true }),
					te: person("2s", "tu", { pairedOnly: true }),
					ce: person("1p", "noi", { pairedOnly: true }),
					ve: person("2p", "voi", { pairedOnly: true })
				},
				dictionary: "si",
				name: (verb) => verb.endsWith("rre") ? `${verb.slice(0, -2)}si` : `${verb.slice(0, -1)}si`,
				verbOf: (word) => {
					const found = /^(.+)rsi$/u.exec(word);
					if (!found) return null;
					return /[aei]$/u.test(found[1]) ? `${found[1]}re` : `${found[1]}rre`;
				},
				helping: ["essere"],
				between: [
					"lo",
					"la",
					"li",
					"le",
					"ne"
				],
				personEndings: {
					mi: /^sono$|(?<!nn|an|on)o$|i$/u,
					ti: /i$/u,
					ci: /mo$/u,
					vi: /te$/u
				}
			}
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			twoWordsAsPrinted: true,
			onlyVerbsInAnyForm: true,
			reflexiveVerbs: true,
			beforeVowel: {
				ad: "a",
				ed: "e",
				od: "o"
			}
		},
		participleAfterHelpingVerb: {
			have: new Set("ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevate avevano ebbe ebbero avrò avrà avranno abbia abbiano avessi avesse avessero avrei avresti avrebbe avrebbero avendo stato stata stati state".split(" ")),
			reflexiveBe: /^(?:(?:mi|ti|si) (?:sono|sei|è|ero|eri|era|erano|sarà|saranno|sia|siano|fosse|fossero|sarei|sarebbe|sarebbero)|ci (?:siamo|eravamo)|vi (?:siete|eravate))$/u,
			be: /^(?:sono|sei|è|siamo|siete|ero|eri|era|eravamo|eravate|erano|sarà|saranno|sia|siano|fosse|fossero|sarebbe|sarebbero|essere)$/u,
			adverbsBetween: new Set("già mai sempre ancora appena più quasi anche".split(" ")),
			afterBe: /^(?:(?:ri)?(?:andat|entrat|uscit|venut|partit|salit|sces|cadut|nat)|arrivat|tornat|stat|success|accadut|diventat|rimast|piaciut|riuscit|sparit|scappat)[oaie]$/u,
			participle: /[ts][oaie]$/u,
			nouns: /* @__PURE__ */ new Set([
				"torto",
				"costi",
				"uniti"
			]),
			state: {
				be: /^(?:sono|sei|è|siamo|siete|ero|eri|era|eravamo|eravate|erano)$/u,
				followedBy: /* @__PURE__ */ new Set([
					"e",
					"ma",
					"o",
					"oggi",
					"ora",
					"adesso",
					"perché"
				]),
				butVerb: /^(?:(?:ri)?iniziat|cominciat|avvenut|accadut|success|cresciut|rimast|diventat|appars|scompars|esplos)[oaie]$/u
			}
		},
		grammarWords: wordSet(`
      a al alla allo ai agli alle di del della dello dei degli delle da dal dalla in nel nella con su sul sulla per tra fra
      il lo la i gli le un uno una
      e ed o ma che se come quando perché anche
      io tu lui lei noi voi loro mi ti si ci vi ne
      mio mia miei mie tuo tua suo sua nostro nostra vostro vostra
      questo questa questi queste quello quella quelli quelle
      non più molto già ancora
      ho hai ha abbiamo avete hanno è sono era erano
    `),
		notThisPhrase: {
			onlyAtEnd: /* @__PURE__ */ new Set([
				"in tutto",
				"lo stesso",
				"per poco",
				"a due",
				"per dieci",
				"sulle prime",
				"ci siamo",
				"in forma",
				"di persona"
			]),
			onlyAtStart: /* @__PURE__ */ new Set(["sempre che", "altro che"]),
			notBefore: {
				"in vita": wordSet("mia tua sua nostra vostra loro"),
				"in serie": wordSet("a b c d"),
				"sul posto": wordSet("di del")
			},
			notAfter: { "ammesso che": wordSet("ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevano avere avendo avrebbe avrebbero") }
		}
	},
	wordPage: {
		articles: {
			one: italianArticle,
			several: italianPluralArticle
		},
		prefixesAndEndings: {
			"ri-": "again",
			"pre-": "before",
			"-etto": "small",
			"-etta": "small",
			"-ino": "small",
			"-ina": "small",
			"-mente": "-ly"
		}
	},
	practice: { infinitiveAsNoun: "yes" }
});
// src/languages/reading/japanese.ts
const JAPANESE = describeReading({
	code: "ja",
	phrases: {
		manyShortWords: "yes",
		verbs: "not checked",
		expressionMatching: "not checked",
		grammarWords: "not checked",
		patternEndsInsideWord: "yes"
	},
	wordPage: {
		historyThroughCharacters: "as printed",
		measureWords: "not checked",
		wholeSentenceInPanel: "yes",
		prefixesAndEndings: "not checked"
	},
	practice: {
		chooseForm: "not checked",
		nounsHaveGender: "no"
	}
});
// src/languages/reading/korean.ts
const KOREAN = describeReading({
	code: "ko",
	phrases: {
		manyShortWords: "yes",
		verbs: "not checked",
		expressionMatching: "not checked",
		grammarWords: "not checked"
	},
	wordPage: {
		historyThroughCharacters: "as Hanja",
		measureWords: "not checked",
		prefixesAndEndings: "not checked",
		besideTheWord: "hanja"
	},
	practice: {
		chooseForm: "not checked",
		nounsHaveGender: "no"
	}
});
// src/languages/reading/norwegian.ts
const NORWEGIAN$1 = describeReading({
	code: "nb",
	phrases: {
		participleAfterHelpingVerb: {
			have: /* @__PURE__ */ new Set(),
			reflexiveBe: NEVER,
			be: NEVER,
			afterBe: NEVER,
			participle: NEVER,
			nouns: /* @__PURE__ */ new Set(),
			state: {
				be: /^(?:er|var|blir)$/u,
				followedBy: wordSet("og men eller nå for"),
				anyAdjective: true
			}
		},
		verbs: {
			verbSecond: true,
			infinitiveMarker: "å",
			infinitive: /[aeiouyæøå]$/u,
			subjects: [
				"jeg",
				"du",
				"han",
				"hun",
				"den",
				"det",
				"vi",
				"dere",
				"de"
			],
			auxiliaries: [
				"ha",
				"være",
				"bli"
			],
			reflexive: {
				pronouns: {
					seg: third(),
					meg: person("1s", "jeg"),
					deg: person("2s", "du"),
					oss: person("1p", "vi"),
					dere: person("2p", "dere")
				},
				dictionary: "seg",
				name: (verb) => `${verb} seg`,
				verbOf: () => null,
				helping: ["ha"],
				between: []
			},
			not: ["ikke"]
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			reflexiveInAnyPerson: true
		},
		grammarWords: wordSet(`
      og i på til av for med som at det en et ei den de dem der her da nå om fra men så eller når enn hvis fordi
      ved under over etter før mot uten hos mellom inn ut opp ned bort hjem
      jeg du han hun vi dere meg deg seg oss ham henne
      min mitt mine din ditt dine sin sitt sine hans hennes vår vårt våre deres dens dets
      ikke også bare jo vel nok visst noe noen ingen alle hver hvert
      er var vært har hadde blir ble blitt kan kunne skal skulle vil ville må måtte bør burde
      hva hvem hvor hvordan hvorfor hvilken hvilket hvilke
      eg ein eit dei dykk ho me frå då ikkje òg berre noko nokon nokre kva kven kvar korleis kvifor vere vore
    `),
		commonestWords: wordSet(`
      være ha gjøre gå komme si se få ta gi stå ligge sitte vite tro tenke
      ting gang tid dag år mann kvinne liv verden del godt bra stor liten ny første mye mange lite annen andre samme
    `),
		notThisPhrase: {
			notAfter: {
				"for at": wordSet(`
          glad glade redd redde åpen åpne lei stolt takknemlig engstelig engstelige bekymret takk takke takker takket
          frykt frykten angst bekymring risiko risikoen fare faren trussel trusselen sjanse sjansen sannsynligheten
          mulighet muligheten muligheter potensial grunnlag bevis beviset holdepunkter uttrykk forståelse argument
          argumenter argumentere argumentert ansvar ansvaret skyld skylden vilkåret forutsetning garanti krav
          sørge sørger sørget kritisert anklaget beskyldt
        `),
				"for å": wordSet(`
          redd redde redsel frykt frykten angst kjent ansvarlig ansvar ansvaret terskel terskelen mulighet muligheten
          muligheter risiko risikoen fare faren sjanse sjansen behov behovet takk takke takker unnskyldning stedet
          dømt tiltalt siktet mistenkt anklaget beskyldt straffet bøtelagt arrestert pågrepet kritisert skryt
        `)
			},
			notBefore: {
				"i vår": wordSet("tid verden familie kultur region by bygd kommune del egen historie klasse gruppe hverdag generasjon"),
				"på en måte": wordSet("som at"),
				"på toppen": wordSet("av"),
				"i starten": wordSet("av"),
				"ha rett": wordSet("til på")
			},
			onlyAtEnd: /* @__PURE__ */ new Set([
				"noe annet",
				"i det siste",
				"i det samme",
				"være for seg"
			]),
			passive: {
				by: "av",
				helpers: wordSet("er var ble blei blir bli blitt blev blevet vart være vært"),
				participle: /(et|t|d)$/u
			},
			verbsWithOtherFirstLetter: /* @__PURE__ */ new Set(["være"])
		}
	},
	wordPage: {
		articles: {
			one: byGender({
				m: "en",
				f: "ei",
				n: "et"
			}),
			several: "no"
		},
		prefixesAndEndings: {
			"u-": "not",
			"gjen-": "again",
			"over-": "over",
			"under-": "under",
			"-løs": "without",
			"-het": "-ness",
			"-inne": "woman"
		}
	}
});
// src/languages/reading/polish.ts
const POLISH = describeReading({
	code: "pl",
	phrases: {
		notThisPhrase: {
			onlyAtStart: /* @__PURE__ */ new Set(["w związku z tym"]),
			notAfter: { "tym samym": /* @__PURE__ */ new Set([
				"w",
				"z",
				"o",
				"na",
				"przy",
				"po",
				"nad",
				"pod",
				"przed"
			]) }
		},
		verbs: {
			infinitive: /(?:ć|c)$/u,
			subjects: [
				"ja",
				"ty",
				"on",
				"ona",
				"ono",
				"my",
				"wy",
				"oni",
				"one"
			],
			auxiliaries: [],
			reflexive: {
				pronouns: { się: { persons: [
					"1s",
					"2s",
					"3s",
					"1p",
					"2p",
					"3p"
				] } },
				dictionary: "się",
				name: (verb) => `${verb} się`,
				verbOf: () => null,
				helping: [],
				between: []
			},
			allForms: true
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			reflexiveInAnyPerson: true
		},
		grammarWords: wordSet(`
      i a w we z ze na do że się nie to jak co ale o po za od przez dla przy bez pod nad przed między u ku czy lub albo
      ja ty on ona ono my wy oni one mnie mi cię ci go jego jej mu nam nas was wam im ich sobie siebie
      mój moja moje moi mojego mojej twój twoja twoje swój swoja swoje nasz nasza nasze wasz wasza wasze
      jest są był była było byli były będzie będą być ten ta te tego tej kto komu kogo co czego tak już też tylko
    `)
	},
	wordPage: {
		prefixesAndEndings: {
			"nie-": "not",
			"-ek": "small",
			"-ik": "small"
		},
		besideTheWord: "gender or partner"
	}
});
// src/languages/reading/portuguese.ts
const PORTUGUESE$1 = describeReading({
	code: "pt",
	phrases: {
		verbs: {
			infinitive: /(?:ar|er|ir|or|ôr)$/u,
			subjects: [
				"eu",
				"tu",
				"você",
				"ele",
				"ela",
				"nós",
				"vós",
				"vocês",
				"eles",
				"elas"
			],
			auxiliaries: ["ter", "haver"],
			reflexive: {
				pronouns: {
					se: third(),
					me: person("1s", "eu"),
					te: person("2s", "tu"),
					nos: person("1p", "nós"),
					vos: person("2p", "vós")
				},
				dictionary: "se",
				name: (verb) => `${verb}-se`,
				verbOf: (word) => /^(.+(?:ar|er|ir|or|ôr))-se$/u.exec(word)?.[1] ?? null,
				helping: ["ter", "haver"],
				between: [
					"o",
					"a",
					"os",
					"as",
					"lhe",
					"lhes"
				],
				personEndings: {
					me: /(?:o|ei|i|va|ia)$/u,
					nos: /mos$/u
				}
			}
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			twoWordsAsPrinted: true,
			onlyVerbsInAnyForm: true,
			reflexiveVerbs: true
		},
		participleAfterHelpingVerb: {
			have: wordSet(`tenho tens tem temos têm tinha tinhas tínhamos tinham teve tiveram terei terá teremos terão tenha tenhamos tenham
        tivesse tivessem tiver tiverem teria teriam ter tendo havia haviam`),
			reflexiveBe: NEVER,
			be: NEVER,
			afterBe: NEVER,
			participle: /(?:[aií]d|(?:fe|escr|d)it|vist|post|abert|cobert)o$/u,
			nouns: wordSet("cuidado sentido resultado estado lado pedido significado passado marido partido conteúdo mercado gado soldado advogado"),
			state: {
				be: /^(?:sou|és|é|somos|são|eras?|éramos|eram)$/u,
				followedBy: /* @__PURE__ */ new Set([
					"e",
					"mas",
					"ou",
					"hoje",
					"agora",
					"porque"
				]),
				always: /^(?:estou|estás?|estamos|estão|estav(?:a|am|as)|estávamos|estev(?:e|am)|estiveram|estar|esteja|estejam)$/u,
				adverbs: /* @__PURE__ */ new Set([
					"acima",
					"abaixo",
					"perto",
					"longe",
					"fora",
					"dentro",
					"demasiado",
					"meio"
				]),
				butVerb: /^considerad[oa]s?$/u
			}
		},
		grammarWords: wordSet(`
      a ao aos à às de do da dos das em no na nos nas num numa por pelo pela pelos pelas para com sem sobre entre até
      o os as um uma uns umas
      e ou mas nem que se como quando porque embora
      eu tu ele ela nós vós eles elas me te lhe lhes
      meu minha meus minhas teu tua seu sua seus suas nosso nossa
      este esta isto estes estas esse essa isso aquele aquela aquilo
      não já muito mais menos também ainda
      há tem têm tinha foi era é são
    `),
		notThisPhrase: {
			onlyAtStart: /* @__PURE__ */ new Set(["e se"]),
			onlyBeforeVerb: { "como se": /ss(e|es|em|emos|eis)$/u },
			notBefore: {
				"na época": wordSet("passada anterior seguinte atual actual de do da dos das em"),
				"de cabeça": wordSet("baixa erguida alta quente fria cheia")
			},
			notAfter: {
				"assim que": wordSet("é foi era será seria fora fosse for sido ser"),
				"agora que": wordSet("diz dizem disse disseram afirma afirmam afirmou informa sei sabe sabemos sabem"),
				"ter sentido": wordSet("me te se nos")
			},
			onlyWithEarlier: { "do que": wordSet("mais menos melhor pior maior menor melhores piores maiores menores antes outro outra outros outras superior inferior superiores inferiores diferente diferentes") }
		}
	},
	wordPage: {
		articles: {
			one: byGender({
				m: "o",
				f: "a"
			}),
			several: byGender({
				m: "os",
				f: "as"
			})
		},
		prefixesAndEndings: {
			"re-": "again",
			"des-": "reverse",
			"mal-": "badly",
			"pre-": "before",
			"-inho": "small",
			"-inha": "small",
			"-mente": "-ly"
		}
	},
	practice: { infinitiveAsNoun: "yes" }
});
// src/languages/reading/russian.ts
const RUSSIAN = describeReading({
	code: "ru",
	phrases: {
		verbs: {
			infinitive: /(?:ть|ться|ти|тись|чь|чься)$/u,
			subjects: [
				"я",
				"ты",
				"он",
				"она",
				"оно",
				"мы",
				"вы",
				"они"
			],
			auxiliaries: []
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			onlyVerbsInAnyForm: true
		},
		grammarWords: "not checked"
	},
	wordPage: { prefixesAndEndings: { "не-": "not" } }
});
// src/languages/reading/spanish.ts
/** The parts a Spanish word is spoken in, by its vowels: a-gua, au-la, a-or-ta. */
const SPANISH_VOWELS = /[iuü]?[aeo][iuy]?|[iuü]+/g;
/** Feminine nouns with "la" before a stressed "a": two letters' names, women (la árbitra), and an English word said "eil". */
const LA_BEFORE_STRESSED_A = /* @__PURE__ */ new Set([
	"hache",
	"alfa",
	"árbitra",
	"angla",
	"ale"
]);
/**
* Whether a Spanish feminine noun takes "el" in the singular, because it begins with a stressed "a", also after a
* silent h: "el agua, las aguas". Without an accent, a word that ends in a vowel, n or s is stressed on the part
* before its last. Of a noun of several words the first counts (el arma blanca), unless it is an adjective (la alta mar).
*/
function takesElThoughFeminine(noun) {
	const [first = "", ...rest] = noun.toLowerCase().split(" ");
	if (LA_BEFORE_STRESSED_A.has(first) || first === "alta" && rest.length > 0 || noun === "alma mater") return false;
	if (/^h?á/.test(first)) return true;
	return /^h?a.*[aeouins]$/.test(first) && !/[áéíóú]/.test(first) && first.match(SPANISH_VOWELS)?.length === 2;
}
const spanishArticle = (gender, noun) => byGender({
	m: "el",
	f: takesElThoughFeminine(noun) ? "el" : "la"
})(gender, noun);
const SPANISH$1 = describeReading({
	code: "es",
	phrases: {
		verbs: {
			infinitive: /(?:ar|er|ir|ír)$/u,
			subjects: [
				"yo",
				"tú",
				"él",
				"ella",
				"usted",
				"nosotros",
				"nosotras",
				"vosotros",
				"vosotras",
				"ellos",
				"ellas",
				"ustedes"
			],
			auxiliaries: ["haber"],
			reflexive: {
				pronouns: {
					se: third(),
					me: person("1s", "yo"),
					te: person("2s", "tú"),
					nos: person("1p", "nosotros"),
					os: person("2p", "vosotros")
				},
				dictionary: "se",
				name: (verb) => `${verb}se`,
				verbOf: (word) => /^(.+(?:ar|er|ir|ír))se$/u.exec(word)?.[1] ?? null,
				helping: ["haber"],
				between: [
					"lo",
					"la",
					"los",
					"las",
					"le",
					"les"
				]
			}
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			twoWordsAsPrinted: true,
			onlyVerbsInAnyForm: true,
			reflexiveVerbs: true
		},
		participleAfterHelpingVerb: {
			have: wordSet(`he has ha hemos habéis han había habías habíamos habíais habían hubo hubieron habré habrás habrá habremos habrán
        haya hayas hayamos hayan hubiera hubieras hubiéramos hubieran hubiese hubiesen habría habrías habríamos habrían haber habiendo`),
			reflexiveBe: NEVER,
			be: NEVER,
			afterBe: NEVER,
			participle: /(?:[aií]d|ch|rt|st|lt|[ie]t)o$/u,
			nouns: /* @__PURE__ */ new Set(),
			state: {
				be: /^(?:soy|eres|es|somos|sois|son|eras?|éramos|eran)$/u,
				followedBy: /* @__PURE__ */ new Set([
					"y",
					"e",
					"o",
					"pero",
					"hoy",
					"porque"
				]),
				always: /^(?:estoy|estás?|estamos|están|estab(?:a|as|an)|estábamos|estuv(?:o|e|ieron|imos)|estar|est(?:é|én))$/u,
				adverbs: /* @__PURE__ */ new Set([
					"arriba",
					"abajo",
					"cerca",
					"lejos",
					"fuera",
					"dentro",
					"demasiado",
					"medio"
				]),
				butVerb: /^considerad[oa]s?$/u
			}
		},
		grammarWords: wordSet(`
      a al ante bajo con contra de del desde durante en entre hacia hasta mediante para por según sin so sobre tras
      el la lo los las un una unos unas
      y e o u ni que pero sino si como cuando donde mientras porque aunque pues luego
      yo tú tu él ella ello ellos ellas nosotros nosotras vosotros vosotras usted ustedes
      me te se nos os le les mí ti sí conmigo contigo consigo
      mi mis tus su sus nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras
      este esta esto estos estas ese esa eso esos esas aquel aquella aquello aquellos aquellas
      qué quién quiénes cuál cuáles cuánto dónde cómo cuándo cual cuales quien quienes cuyo cuya
      no ya muy más menos tan también tampoco aún todavía casi solo sólo
      algo alguien nada nadie algún alguno alguna algunos algunas ningún ninguno ninguna
      he has ha hemos habéis han había habías habíamos habían haya hay habría hubo
    `),
		commonestWords: wordSet(`
      ser estar tener hacer ir poder decir ver dar saber querer llegar pasar deber poner parecer quedar creer hablar
      llevar dejar seguir encontrar llamar venir pensar salir volver tomar conocer vivir sentir mirar
      es era fue son está estaba
      cosa vez tiempo día año hombre mujer vida mundo parte bien así ahora todo toda todos todas otro otra otros otras
      mismo misma bueno buena grande gran nuevo nueva primero primera mucho mucha muchos muchas poco poca
    `),
		notThisPhrase: {
			onlyAtEnd: /* @__PURE__ */ new Set([
				"de malas",
				"hasta la próxima",
				"no es nada",
				"como nuevo",
				"y qué",
				"en punta",
				"al punto"
			]),
			notAfter: { "a la renta": /* @__PURE__ */ new Set(["impuesto", "impuestos"]) },
			notBefore: {
				"antes del día": /* @__PURE__ */ new Set(["de", "del"]),
				"al fin": /* @__PURE__ */ new Set(["de", "del"]),
				"de cerca": /* @__PURE__ */ new Set(["de"]),
				"de la mano de": /* @__PURE__ */ new Set(["obra"]),
				"de la mano": /* @__PURE__ */ new Set(["de"]),
				"en tierra": /* @__PURE__ */ new Set(["batida"]),
				"sobre el terreno": /* @__PURE__ */ new Set(["de"]),
				"de pena": /* @__PURE__ */ new Set(["de"]),
				"de seguro": /* @__PURE__ */ new Set(["de"]),
				"en parte": /* @__PURE__ */ new Set(["de", "del"])
			}
		}
	},
	wordPage: {
		articles: {
			one: spanishArticle,
			several: byGender({
				m: "los",
				f: "las"
			}),
			masculineBeforeFeminine: takesElThoughFeminine
		},
		prefixesAndEndings: {
			"re-": "again",
			"des-": "reverse",
			"mal-": "badly",
			"sub-": "under",
			"pre-": "before",
			"contra-": "against",
			"-ito": "small",
			"-ita": "small",
			"-illo": "small",
			"-uelo": "small",
			"-mente": "-ly"
		}
	},
	practice: { infinitiveAsNoun: "yes" }
});
// src/languages/reading/swedish.ts
const SWEDISH$1 = describeReading({
	code: "sv",
	phrases: {
		participleAfterHelpingVerb: {
			have: /* @__PURE__ */ new Set(),
			reflexiveBe: NEVER,
			be: NEVER,
			afterBe: NEVER,
			participle: NEVER,
			nouns: /* @__PURE__ */ new Set(),
			state: {
				be: /^(?:är|var|blir)$/u,
				followedBy: wordSet("och men eller idag nu för"),
				anyAdjective: true
			}
		},
		verbs: {
			verbSecond: true,
			infinitiveMarker: "att",
			infinitive: /[aeiouyåäö]$/u,
			subjects: [
				"jag",
				"du",
				"han",
				"hon",
				"den",
				"det",
				"vi",
				"ni",
				"de"
			],
			auxiliaries: [
				"ha",
				"vara",
				"bli"
			],
			reflexive: {
				pronouns: {
					sig: third(),
					sej: third(),
					mig: person("1s", "jag"),
					mej: person("1s", "jag"),
					dig: person("2s", "du"),
					dej: person("2s", "du"),
					oss: person("1p", "vi"),
					er: person("2p", "ni")
				},
				dictionary: "sig",
				name: (verb) => `${verb} sig`,
				verbOf: () => null,
				helping: ["ha"],
				between: []
			},
			not: ["inte", "icke"]
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			reflexiveInAnyPerson: true
		},
		grammarWords: wordSet(`
      och i på till av för med som att det en ett den de dem där här då nu om från men så eller när än eftersom
      jag du han hon vi ni mig dig honom henne oss er sig man
      min mitt mina din ditt dina sin sitt sina hans hennes vår vårt våra ert era deras dess
      är var varit har hade haft blir blev blivit kan kunde ska skulle vill ville måste får fick inte vid hos under över efter före utan mot
    `),
		notThisPhrase: {
			notAfter: { "för att": wordSet(`
          rädd rädda risk risken stället misstänkt misstänkta åtalad åtalade dömd dömda anklagad anklagade tack tacka
          tacksam förståelse ansvar ansvaret ansvarig känd kända orolig oroliga oro ängslan ångest rädsla rädslan
          förutsättning förutsättningen förutsättningar möjlighet möjligheten bevis argument sannolikheten
        `) },
			notBefore: {
				"få rätt": wordSet("till att"),
				"med ens": wordSet("eget egen egna")
			},
			passive: {
				by: "av",
				helpers: wordSet("är var blev blir bli blivit vara varit"),
				participle: /(en|na|ad|ade|at|t|dd|dda)$/u
			},
			verbsWithOtherFirstLetter: /* @__PURE__ */ new Set(["vara"]),
			strongParticiple: /(en|na)$/u
		}
	},
	wordPage: {
		articles: {
			one: byGender({
				n: "ett",
				c: "en"
			}),
			several: "no"
		},
		prefixesAndEndings: {
			"o-": "not",
			"åter-": "again",
			"miss-": "wrongly",
			"-lös": "without",
			"-are": "person who does it",
			"-het": "-ness",
			"-inna": "woman"
		}
	}
});
// src/languages/reading/thai.ts
const THAI = describeReading({
	code: "th",
	phrases: {
		verbs: "not checked",
		expressionMatching: "not checked",
		grammarWords: "not checked"
	},
	wordPage: {
		measureWords: "yes",
		prefixesAndEndings: "not checked"
	},
	practice: {
		chooseForm: "no",
		wordsNeverChange: "yes",
		nounsHaveGender: "no"
	}
});
// src/languages/reading/turkish.ts
const TURKISH = describeReading({
	code: "tr",
	phrases: {
		expressionMatching: { anyFormOfLastVerb: /\p{L} \p{L}*m[ae]k$/u },
		verbs: "not checked",
		grammarWords: "not checked"
	},
	wordPage: { prefixesAndEndings: {
		"-siz": "without",
		"-sız": "without",
		"-suz": "without",
		"-süz": "without"
	} },
	practice: {
		chooseForm: "not checked",
		nounsHaveGender: "no"
	}
});
// src/languages/reading/ukrainian.ts
const UKRAINIAN = describeReading({
	code: "uk",
	phrases: {
		verbs: {
			infinitive: /(?:ти|тися|тись)$/u,
			subjects: [
				"я",
				"ти",
				"він",
				"вона",
				"воно",
				"ми",
				"ви",
				"вони"
			],
			auxiliaries: []
		},
		expressionMatching: {
			anyFormOfFirstWord: true,
			onlyVerbsInAnyForm: true
		},
		grammarWords: "not checked"
	},
	wordPage: { prefixesAndEndings: { "не-": "not" } }
});
// src/languages/reading/vietnamese.ts
const VIETNAMESE = describeReading({
	code: "vi",
	phrases: {
		verbs: "not checked",
		notThisPhrase: { onlyAtEnd: /* @__PURE__ */ new Set(["cũng được"]) },
		expressionMatching: "not checked",
		grammarWords: "not checked"
	},
	wordPage: {
		familyWordsForYou: [
			{
				older: true,
				words: [{
					word: "ông",
					who: "grandfather; an old man",
					answers: ["cháu"]
				}, {
					word: "bà",
					who: "grandmother; an old woman",
					answers: ["cháu"]
				}]
			},
			{
				older: true,
				words: [
					{
						word: "bố/ba",
						who: "father",
						answers: ["con"]
					},
					{
						word: "mẹ/má",
						who: "mother",
						answers: ["con"]
					},
					{
						word: "bác",
						who: "anyone older than your parents",
						answers: ["cháu"]
					},
					{
						word: "chú",
						who: "a man younger than your parents",
						answers: ["cháu"]
					},
					{
						word: "cô",
						who: "a woman younger than your parents; a teacher",
						answers: ["cháu", "em"]
					},
					{
						word: "dì",
						who: "mother's younger sister",
						answers: ["cháu"]
					},
					{
						word: "cậu",
						who: "mother's younger brother",
						answers: ["cháu"]
					}
				]
			},
			{
				older: true,
				words: [{
					word: "anh",
					who: "older brother; a man a bit older",
					answers: ["em"]
				}, {
					word: "chị",
					who: "older sister; a woman a bit older",
					answers: ["em"]
				}]
			},
			{
				older: false,
				words: [
					{
						word: "em",
						who: "anyone a bit younger than you",
						answers: ["anh", "chị"]
					},
					{
						word: "con",
						who: "your child",
						answers: ["bố", "mẹ"]
					},
					{
						word: "cháu",
						who: "grandchild; a child, to an older person",
						answers: [
							"ông",
							"bà",
							"bác",
							"chú",
							"cô",
							"dì",
							"cậu"
						]
					}
				]
			}
		],
		measureWords: "yes",
		prefixesAndEndings: "not checked",
		saidTwice: "softer"
	},
	practice: {
		chooseForm: "no",
		wordsNeverChange: "yes",
		nounsHaveGender: "no"
	}
});
new Map([
	ENGLISH,
	SPANISH$1,
	FRENCH$1,
	GERMAN,
	ITALIAN$1,
	PORTUGUESE$1,
	KOREAN,
	JAPANESE,
	CHINESE,
	ARABIC,
	RUSSIAN,
	UKRAINIAN,
	HINDI,
	THAI,
	VIETNAMESE,
	TURKISH,
	INDONESIAN,
	POLISH,
	DUTCH,
	SWEDISH$1,
	NORWEGIAN$1,
	DANISH$1,
	FINNISH
].map((description) => [description.code, description]));
// src/forms/turkish-nouns.ts
/**
* Turkish nouns, adjectives and postpositions take chains of endings too: plural, "my/your/its", case, "the one
* in", and "is/was" (karşısına: karşı + its + to; duvardaki: duvar + in + the one; gibiydi: gibi + was). Turkish's
* table of forms keeps only spellings ranked in wordfreq (tools/build-forms.py), so on text never used for a check a
* fifth of Turkish words showed no definition, most of them such forms of a word the table holds (sprint 2, 15 Dec
* 2026). A spelling the table does not know is read as such a form where a dictionary word the table holds starts it
* and the rest is a chain of these endings. A verb with verb endings to the end of the word is read first
* (turkish-verbs.ts): "aldı" is "took", not "was red".
*/
const V = "[ıiuü]";
const A = "[ae]";
/** A whole chain of them, which may be empty. A verb made into a noun takes the same (turkish-verbs.ts). */
const NOUN_ENDING_CHAIN = `${`(?:l${A}r)?`}${`(?:${V}?m${V}z|${V}?n${V}z|${V}?m|${V}?n|s?${V}|l${A}r${V})?`}${`(?:n?[dt]${A}n|n?[dt]${A}|y?l${A}|n?[cç]${A}|[yn]?${V}n|[yn]?${A}|[yn]?${V})?`}(?:ki)?${`(?:y?[dt]${V}r|y?d${V}|y?s${A}|y?m${V}ş)?(?:y?${V}m|s${V}n${V}z|s${V}n|y?${V}z|l${A}r)?`}`;
new RegExp(`^${NOUN_ENDING_CHAIN}$`, "u");
/** Who it is about, after "is", "was" and "if" (müdürdük: we were). */
const PERSON$1 = `(?:l${A}r|y?${V}m|m|n|k|y?${V}z|n${V}z|s${V}n(?:${V}z)?)?`;
new RegExp(`^(?:ki|yken|y?l${A}|(?:[dt]${V}r|y?d${V}|t${V}|ys${A})${PERSON$1})$`, "u");
new RegExp(`^(?:([dt]${V}r)|[dt]${V})${PERSON$1}$`, "u");
new RegExp(`^y?l${A}$`, "u");
// src/forms/turkish-verbs.ts
/**
* Turkish verbs take long chains of endings (edilmiştir: et + passive + evidential + "is"), more than any table of
* forms lists: Turkish's table keeps only spellings ranked in wordfreq (tools/build-forms.py), and on news text most
* verb forms were then saved as printed ("edildi", "olmuştur", "inanılmaz"; the readiness check, 14 Dec 2026). A
* spelling the table does not know is read as a verb where a verb's stem starts it and the rest is a verb's endings:
* its dictionary form, the infinitive (-mak or -mek, by the stem's last vowel), is the one the table holds.
*/
/** Voice (passive -il/-in, causative -dir/-t, reciprocal -iş), as Turkish harmony writes it. */
const VOICE = "(?:[ıiuü]?l|[ıiuü]?n|[dt][ıiuü]r|t|[ıiuü]ş)*";
/** Negation -me/-ma, the -m of -miyor, or cannot -eme/-ama (edilemedi, ulaşılamadı). */
const NEGATION = "(?:y?[ae]m[ae]|m[ae]|m(?=[ıiuü]yor))?";
new RegExp(`^${VOICE}${NEGATION}(?:[dt][ıiuü]|m[ıiuü]ş|[ıiuü]?yor|y?[ae]c[ae][kğ]|[ae]r|[ıiuü]r|m[ae]z|m[ae]l[ıi]|s[ae]|m[ae]k|m[ae]|y?[ae]n|[dt][ıiuü][kğ]|y?[ae]r[ae]k|y?[ıiuü]p|y?[ıiuü]nc[ae]|m[ae]d[ae]n|y?[ae]b[ıi]l)`, "u");
/** Can: -ebil, before the ending (görebildi). */
const CAN = "(?:y?[ae]b[ıi]l)?";
/** The endings a sentence's verb has: past, evidential, present, future, aorist, necessity, conditional. */
const SENTENCE_ENDING = "(?:[dt][ıiuü]|m[ıiuü]ş|[ıiuü]?yor|y?[ae]c[ae][kğ]|[ae]r|[ıiuü]r|m[ae]z|m[ae]l[ıi]|s[ae])";
/** "Was, if, it seems, is, while" after such an ending (gidiyordu, giderse, giderken). */
const WAS = "(?:y?[dt][ıiuü]r?|y?m[ıiuü]ş|y?s[ae]|y?ken)?";
/** Who does it: "I, you, we, they" (gittim, gidiyorsunuz, gitmişler). */
const PERSON = "(?:l[ae]r|y?[ıiuü]m|s[ıiuü]n(?:[ıiuü]z|l[ae]r)?|y?[ıiuü]z|n[ıiuü]z|m|n|k)?";
/**
* The endings that make a noun or adjective of a verb, which then takes a noun's endings (gelenlerin, yaptığını,
* gelinceye). Not -iş: most such words have a meaning of their own in the dictionary (yürüyüş, a walk).
*/
const NOUN_OF_VERB = "(?:y?[ae]n|[dt][ıiuü][kğ]|y?[ae]c[ae][kğ]|m[ae][kğ]?|m[ıiuü]ş|y?[ıiuü]nc[ae])";
/** Endings nothing follows: "by doing, and, without" (giderek, gidip, gitmeden). */
const LAST_ENDING = "(?:y?[ae]r[ae]k|y?[ıiuü]p|m[ae]d[ae]n)";
/** What Turkish makes another word with: "-ness", "with", "without", "who does it", "of" (gelişmişlik, tutarsız). */
const WORD_MAKING = "(?:l[ıiuü][kğg]?|s[ıiuü]z|c[ıiuü]|s[ae]l)";
new RegExp(`^${VOICE}${NEGATION}${CAN}(?:(?:y?[ıiuü]n(?:[ıiuü]z)?|y?[ae]l[ıi]m|y?[ae]y[ıi]m|s[ıiuü]n(?:l[ae]r)?)|(?:[ae]r|[ıiuü]r|m[ae]z|m[ıiuü]ş|yormuş|m[ae])[cç][ae]s[ıi]n[ae]|${LAST_ENDING}|(?:${SENTENCE_ENDING}|y?[ae]m[ae]z|${NOUN_OF_VERB}|(?:y?[ıiuü](?:ş|c[ıiuü])|m[ae]ks[ıi]z[ıi]n|m[ae]y[ae]l[ıi])|[dt][ıiuü]g|m[ae]k)${WORD_MAKING}*${NOUN_ENDING_CHAIN}(?:m[ıiuü](?:y?[ıiuü][mz]|s[ıiuü]n(?:[ıiuü]z)?|d[ıiuü]r)?)?)$`, "u");
new RegExp(`^${VOICE}${NEGATION}${CAN}(?:${SENTENCE_ENDING}(?:l[ae]r)?${WAS}${PERSON}${WAS}|${NOUN_OF_VERB}${NOUN_ENDING_CHAIN}|${LAST_ENDING})$`, "u");
new RegExp(`^(?:${WORD_MAKING}+${NOUN_ENDING_CHAIN}|[ıiuü]n[ıiuü]n)$`, "u");
const words$2 = (text) => new Set(text.split(" "));
const of = (asking, opening, exclaims = true) => ({
	asking: words$2(asking),
	opening: words$2(opening),
	exclaims
});
words$2("так тем того прежде перед раньше");
words$2("mange mye mykje meget lenge længe langt lang lange stor stort store ofte tit godt gammel gammelt gamle høy høyt høj højt dyr dyrt viktig viktige vigtig vigtigt tidlig tidligt sent sen fort hurtig hurtigt raskt tung tungt bred bredt dyp dypt dyb dybt lite lidt liten lille varm varmt kald kaldt kold koldt sterk stærk alvorlig alvorligt vanskelig vanskeligt svært lett let få");
({ ...of("что как чем", "а и ну но да вот") }), { ...of("що як чим який яка яке які", "а і й та ну але") }, { ...of("hvor", "") }, { ...of("hvor", "") }, of("wie", "und aber oder na ja also"), of("che come perché", "e ed ma o"), of("que como", "e mas ou a"), of("que qui", "et mais ou", false);
// src/text/verb-or-noun.ts
const VERB = "verb";
const NOUN = "noun";
/** Any class but a verb's (sense-fit.ts): the word keeps the order its other senses have, so that a number stays one. */
const ANY_BUT_VERB = "any but verb";
const words$1 = (text) => new Set(text.split(" "));
const isIn = (set, word) => word !== void 0 && set.has(word);
const ends = (ending, word) => word !== void 0 && ending.test(word);
words$1("som end enn än før för inden innan");
/** A capital inside a sentence, after a word without one: a noun or part of a name ("el Estado", "lo Stato"), never a verb: 1,226 of 1,228 in the Romance languages. */
const hasCapitalInside = ({ printed, lastPrinted }) => /^\p{Lu}\p{Ll}/u.test(printed) && /^\p{Ll}/u.test(lastPrinted ?? "");
const CAPITAL_INSIDE = [hasCapitalInside, ANY_BUT_VERB];
const NONE = /* @__PURE__ */ new Set();
words$1("jeg du han hun vi man"), words$1("sig mig dig os"), words$1("en et den det de ikke aldrig"), words$1("hel hele helt klar klart blot træt slet del"), words$1("hvor hver hvert enhver ethvert første sidste eneste al alt den det de alle mange flere nogle min mit mine din dit dine sin sit sine vores hans hendes deres anden andet andre"), words$1("har havde have haft er var blev bliver blive blevet være været"), words$1("min mit mine din dit dine sin sit sine vores hans hendes deres alle mange flere to tre fire fem seks syv otte ni ti"), words$1("er var har havde blev bliver kan kunne skal skulle vil ville må måtte");
words$1("jeg du han hun vi man eg ho dei"), words$1("seg meg deg oss"), words$1("en et ei den det de ikke aldri ein eit ikkje"), words$1("hel hele helt klar klart"), words$1("hvor hver hvert enhver ethvert første siste eneste all alt den det de alle mange flere noen min mitt mine din ditt dine sin sitt sine vår vårt våre hans hennes deres annen annet andre"), words$1("har hadde ha hatt er var ble blir bli blitt være vært"), words$1("mitt mine ditt dine sitt sine vårt"), words$1("er var har hadde ble blir kan kunne skal skulle vil ville må måtte");
words$1("jag du han hon vi man ni"), words$1("sig mig dig oss"), words$1("en ett den det de inte aldrig"), words$1("hel hela helt klar klart andra vart bort nära"), words$1("hur varje varenda första sista enda all allt den det de vilken alla många flera några min mitt mina din ditt dina sin sitt sina vår vårt våra hans hennes deras annan annat andra"), words$1("har hade ha haft är var blev blir bli blivit vara varit"), words$1("min mitt mina din ditt dina sin sitt sina vår vårt våra hans hennes deras alla många flera två tre fyra fem sex sju åtta nio tio");
words$1("andere beide elke iedere hun mijn onze ons uw jouw veel vele twee drie vier vijf zes zeven acht negen tien geen haar alle enkele deze");
words$1("leven vertrouwen vermogen eten wezen verleden optreden");
/** Pronouns that a hyphen joins only to a verb: "[Écoute]-moi", "[Lave]-toi", "[Conta]-me tudo". */
const JOINED_PRONOUN = words$1("moi toi le la les nous vous lui leur tu il elle on ils elles je ce t me te se lhe lhes nos vos o a os as lo los las");
function romanceRules(of) {
	return [
		[({ joined }) => isIn(JOINED_PRONOUN, joined), VERB],
		CAPITAL_INSIDE,
		[({ last, word, lists }) => last !== void 0 && (lists.has("prepositions", last) || lists.joined(last) !== void 0) && !of.notPrepositions.has(last) && !of.verbAfterPreposition.test(word), ANY_BUT_VERB],
		[({ last, next, word, lists }) => isIn(of.articles, next) && !of.notBeforeArticle.test(word) && (last === void 0 || isIn(of.conjunctions ?? NONE, last) || of.insideClause && !lists.has("prepositions", last) && !lists.has("articles", last) && !of.beforeNoun.has(last)), VERB],
		[({ last, next, word }) => last === void 0 && isIn(of.beforeNoun, next) && !of.notBeforeArticle.test(word), VERB],
		[({ startsSentence, next, word, lists }) => startsSentence && of.noVerbBeforePreposition !== void 0 && !of.noVerbBeforePreposition.has(word) && next !== void 0 && next !== "de" && lists.has("prepositions", next), VERB]
	];
}
words$1("el los un una las"), words$1("como"), words$1("mi mis tu tus su sus este esta ese esa aquel aquella primer primera cualquier"), words$1("junto presente frecuente aumento así además");
words$1("le la les un une l'"), words$1("en comme"), words$1("mon ma mes ton ta tes son sa ses notre votre leur ce cet cette ces");
words$1("costa costano dura pesa vale manca resta");
[...romanceRules({
	articles: words$1("il lo i gli un uno una l'"),
	verbAfterPreposition: /[aei]r(?:e|si|l[aeio]|n?e|mi|ti|ci|vi)?$/u,
	notPrepositions: words$1("come"),
	notBeforeArticle: /[ts][oaie]$/u,
	insideClause: false,
	beforeNoun: words$1("questo questa quel quella mio mia suo sua tuo tua"),
	conjunctions: words$1("e ed ma che quando se perché mentre poi")
})];
words$1("o os um uma as"), words$1("como nos"), words$1("meu minha seu sua este esta esse essa");
words$1("aç kur koy ara özetle işaretle");
words$1("ye iç duy ayırt");
words$1("koy bin in dokun");
words$1("acele kabul devam hareket dikkat takip yardım iddia elde arz davet söz ilan belli ikram tavsiye rahatsız fark rica ziyaret tekrar dans itiraf işaret tarif idare tespit terk hizmet merak sevk muayene temin rahat müracaat muhafaza feda takdir ilave tercih teklif alay yok şikâyet şikayet park ihmal kontrol tamir isyan icat itiraz eşlik hitap teslim istifa göç dua telefon takdim tahmin ispat arzu cesaret teşvik tayin ifade tasvir talep iptal haberdar ayırt organize rezerve kayıt not test mesaj");
words$1("spil sæt slet fjern start sluk tjek vis lad skift tweet lav skru gem post put øg ring marker svar spol ryd list opret hjælp køb stop hør kald læg byg føl luk drik bær kast løb lev hold tag"), words$1("spill legg slett sett fjern start sjekk lag vis svar post søk opprett hopp hjelp ring list stopp kjøp hør kall bygg føl lukk drikk bær kast vent stå løp snakk"), words$1("öppna ring sätt ställ tweeta schemalägg tysta hjälp låt försök känn håll köp spring ligg lev tag"), words$1("voeg open stuur start check post zoek bestel schakel begin antwoord toon sla boek plan speel zet stel laat noem werk hoor bel bouw drink koop vang klink lach stap loop rij luister ren"), words$1("spiel spiele buche starte schreibe stelle stell schalte sage warte lauf reich twittere lösche füge plane suche zeige frage antworte"), words$1("lisää lue luo peru toista varaa tilaa mykistä"), words$1("tira haz borra cuenta llama toca marca busca programa"), words$1("recherche commande programme réserve liste note marque montre mets"), words$1("imposta leggi fissa attiva cerca chiama conferma modifica cambia taglia"), words$1("ustaw"), words$1("شغل قول قولي"), words$1("volta liga procura reserva marca conta toca toque compra lista");
words$1("er var har kan vil skal bliver blev og eller af som ikke i"), words$1("er var har kan vil skal blir ble og eller av som ikke"), words$1("är var har hade kan ska kommer blir blev och eller av som"), words$1("is was heeft kan en of van die vorig jaren volgend"), words$1("ist war hat kann und oder der von"), words$1("ja on oli tai joka"), words$1("es era ha fue y o de del que"), words$1("est était a et ou de du des qui que"), words$1("è era ha e o di della dello dei che"), words$1("é era foi e ou de do da dos que");
words$1("trabajo lloro vivo juego canto camino cuento cocino uso paso beso odio sueño saco recibo pago cambio baño viajo estudio dibujo regalo abrazo gasto deseo intento apoyo bailo entro espero"), words$1("canto cerco leggo cammino lavoro studio gioco ascolto odio bacio abito vivo parto torno resto aspetto nuoto porto aiuto cambio sogno ballo disegno ricordo cucino guido fumo viaggio riposo suono volo salto taglio"), words$1("canto fico toco caminho trabalho estudo jogo olho beijo vivo parto encontro choro conto corro sonho gosto uso passo pinto desenho preciso espero começo gasto desejo");
words$1("cuentas compras cocinas sales pasas ayudas juegas trabajas"), words$1("canti giochi odi baci abiti parti resti aspetti conti nuoti sogni ricordi viaggi lavori studi balli cammini"), words$1("voltas compras partes contas procuras ajudas trabalhas jogas gostas moras precisas");
words$1("y o u de del es era fue entre contra"), words$1("e ed o di del dello della dei degli delle è era fu tra fra"), words$1("e ou de do da dos das é era foi entre contra");
words$1("gosto preciso gostas precisas");
words$1("no non não nunca mai");
words$1("mi ti vi");
words$1("रहा रही रहे जा जाओ जाइए जाना जाता जाती जाते गया गयी गई गए गये सका सकता सकती सकते");
words$1("चाहता चाहती चाहते चाहिए");
words$1("मुझे हमें तुम्हें उसे उन्हें आपको तुझे");
words$1("सोना खाना");
words$1("गई गयी गईं गयीं है हैं थी थीं जा जाती जाएगी जाए जानी और कि");
words$1("से में पर का की के को आई आएगी आती जाती चल चली रुकी छूट स्टॉप अड्डा अड्डे चालक");
words$1("मेरी हमारी अगली पहली आखिरी स्कूल यह वह");
words$1("nogle noen några meget mycket svært ganske kun bare så om på er for af av de med end hvor efter etter rundt veldig ytterst relativt forholdsvis derfor");
words$1("som der hvad hva da når hvis at fordi mens");
const NOUN_AFTER_ARTICLE = [[({ last, lists }) => last !== void 0 && (lists.has("articles", last) || lists.joined(last) !== void 0), NOUN]];
words$1("te er we wij ze zij jullie wat wie het dit zou zouden zal zullen kan kunnen moet moeten mag mogen niet nodig deze beide allen beiden toch daardoor daarom");
words$1("eigen eerste tweede laatste grote nieuwe hele twee drie beide");
words$1("jag du han hon den det vi ni de dom man en ett min mitt din ditt hans hennes deras alla någon något ingen inget inte detta denna dessa");
words$1("en min din sin vores hans hendes deres");
words$1("de alle disse mine dine sine vore nogle andre ingen denne dette måske hele store første sidste flere begge begges ofte lige mange hendes deres danske nye gamle private visse unge samme samtlige følgende ministre sådanne enkelte hvide små ene");
words$1("andra alla våra dessa denna detta mina dina sina båda flera egna samma stora sådana några många hela vilka vissa inga enda olika nya små sista första svenska finska så på då deras unga gamla fria vanliga höga mamma pappa udda eventuella vilja");
words$1("sto stai sta stanno stava stavano spero spera spinge spinse sposa sposò scrive scopre scoprì scoprono");
words$1("tu ti non ci mi se che chi dove come perché ora quanto già");
words$1("o os as um uma você vocês ele ela eles elas eu nós isso isto este esta estes estas esse essa alguém algum alguma houver houvesse for fosse forem quiser quiserem puder pudesse tiver tivesse estiver estivesse der fizer não todos todas");
words$1("saber sabe sei ver perguntou pergunta perguntar dúvida questão avaliar decidir verificar ignora sabem sabia sabemos perguntam como mesmo só exceto salvo mas");
/** "[Foi] procurar", went to look for. */
const PORTUGUESE_INFINITIVE = /[aei]r$/u;
/** Words after "was" that end as an infinitive does. */
const NOUNS_IN_R = words$1("ser lugar qualquer melhor maior menor pior autor diretor professor particular popular militar titular sequer");
words$1("jeg jag du han hun hon vi man i ni dere ikke inte ikkje eg ho dei");
words$1("det de den der en et ett noen noe nogen noget någon något alle alla dette denne detta denna");
words$1("ikke inte ikkje selv även som på se eller spurte spurgte undrar undrer undre fråga spørge spørre lurer");
words$1("er var har hadde havde hade kan kunne skal skulle vil ville må måtte får fikk fik fick blir ble bliver blev ska skall vill är kunde måste bör fanns finns finnes findes gir giver ger gikk gik gick går gjør gjorde gør gör ser så sa sagde sade sier siger säger kom kommer sto stod står lå låg ligger bor skjer sker hender heter hedder jeg jag du han hun hon vi man de ni dere det ikke inte aldri aldrig også också alltid altid altså bare bara nå nu ofte ofta selv fortsatt stadig fremdeles faktisk virkelig allerede redan bäst dessutom på til till med gjennom gennem genom etter efter under uten uden utan direkte direkt gjerne gärna helt");
words$1("en et ett ei om för helst regel følge exempel eksempel mulig möjligt kjent kendt sagt sådan den dette sin sitt sit mor far barn lærer leder politiker journalist forfatter forventet følger tidligere første");
words$1("så samme samma slik slike sådan sådana sådant like lige lika likesom ut ud opp op rolle rollen ord betraktes betragtes betraktas regnes räknas regnet kjent kendt känd brukt brugt används oppfattes oppleves oppleve fremstår fungerer fungerar jobber jobbet arbejder arbetar sent begynte bedre");
words$1("det de dem den dei hva hvad vad hvem hvilken noe noen noget nogen något någon alt allt alle alla mange mennesker människor folk ingen samtidig samtidigt første siste eneste");
words$1("at er men var hvor om og hvis kan blev skal fordi så når kommer da bliver må indtil har mens vil ville kunne skulle findes sker selvom siden inden før end end hvordan hvorfor sidder sad står stod ligger lå bor opstår havde kom gik går eller som");
words$1("één twee drie vier vijf zes zeven acht negen tien elf twaalf half kwart ongeveer middernacht");
words$1("ich du er sie es wir ihr man der die das dies dieser diese dieses jemand niemand mein meine sein seine ihre unser unsere sich mir mich ihm ihn uns ihnen plötzlich dann endlich keiner einer in im nach vor bei an am ab auf mit");
/** The past of "to go" and of "to be", which Spanish and Portuguese write alike: "[Fui] al mercado" (went), "[fui] feliz" (was). */
const wentOrWas = (forms, isGoing) => Object.fromEntries(forms.split(" ").map((form) => [form, [[isGoing, VERB], [() => true, "auxiliary"]]]));
({ ...wentOrWas("fui foi fomos foram", ({ next }) => isIn(words$1("ao aos à até embora ter"), next) || ends(PORTUGUESE_INFINITIVE, next) && !isIn(NOUNS_IN_R, next)) }), { ...wentOrWas("fui fue fuimos fueron fuiste", ({ last, next }) => isIn(words$1("a al hacia"), next) || isIn(words$1("me te se nos os"), last)) }, [...NOUN_AFTER_ARTICLE], [...NOUN_AFTER_ARTICLE];
// src/dictionary/arabic-word-class.ts
/** A line that only says what the noun or adjective is made from ("verbal noun of تَحَدَّثَ (form V)"): the verb's own meaning tells more. */
const MADE_FROM = /^(?:verbal noun|instance noun|(?:active|passive) participle|elative degree) of\b/iu;
/** Whether the line only says what the word is made from. The dictionary form it names is then the verb itself, whose meanings stay in their order. */
const isMadeFrom = (definition) => MADE_FROM.test(definition.text);
// src/dictionary/letter-names.ts
/**
* Senses that only name a letter of the alphabet: Spanish ese "The name of the Latin-script letter S/s.", de "D", te
* "T". In a book the word is almost always the other word written the same (esos "those", de "of"), so a letter's name
* goes after every other sense of an entry and is never the sense picked for a sentence while there is another (Ane's
* Practice card asked esos as "The name of the Latin script letter S/s.", 10 Dec 2026). A spelling-alphabet word counts too:
* William showed "radiotelephony clear-code word for the letter W." in a novel (English check, 17 Dec 2026).
*/
const LETTER_NAME = /^(?:the )?name of the (?:[\p{L}-]+ ){0,3}letter\b|^the \p{L}+ letter of the\b|^(?:\(?radiotelephony\)? )?(?:clear-code|code) word for the letter\b/iu;
/** Whether a sense only names a letter. */
function isLetterName(text) {
	return LETTER_NAME.test(text.trim());
}
// src/dictionary/sense-fit.ts
/**
* Which of a word's meanings fits its sentence, read off the sentence's
* translation (follow-up F1): the meaning whose words the translation uses.
* "La señora Potter era hermana…" → "Mrs Potter was the sister…": "was" is a
* form of "be", so "to be" fits and "era, age" does not.
*
* Words are compared by their base form: for English, the irregular forms of
* common verbs and the usual endings (-s, -es, -ies, -ed, -ing) are taken off;
* for other languages the words are compared as they are, in lower case.
*/
/** English words that say nothing about which meaning fits. */
const FILLER = new Set("a an the to of in on at by for with from as or and but not no be is it its this that these those one someone something sb sth etc".split(" "));
/** An English contraction's second part, a word of its own: "it's" is "it" and "'s" (is), "they're" "they" and "'re". */
const CONTRACTED = /^(\p{L}+)('(?:s|re|m|ve|ll|d))$/u;
function words(text) {
	return (text.toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? []).flatMap((w) => {
		const parts = w.match(CONTRACTED);
		return parts ? [parts[1], parts[2]] : [w];
	});
}
/** Whether one of a meaning's glosses, between commas and semicolons, is "be" alone: "to be (as a result of something)". */
function beAlone(meaning) {
	return meaning.replace(/\([^)]*\)/g, " ").split(/[,;]/).some((gloss) => {
		const said = words(gloss);
		return said.includes("be") && said.every((w) => FILLER.has(w) || w === "there");
	});
}
/** The words of a meaning that can be matched: what is outside brackets, without filler unless it is all filler. */
function tellingWords(meaning, english) {
	const outside = words(meaning.replace(/\([^)]*\)/g, " ")).filter((w) => !w.startsWith("'"));
	const telling = outside.filter((w) => !english || !FILLER.has(w) || w === "be");
	return telling.length > 0 ? telling : outside;
}
/**
* The words of a meaning by their base form, each word once: "fire; the act of firing" says fire once, and does not fit
* "Fire!" better than "fire" does (25 Dec 2026). The value says whether the meaning has the word only with -ing.
*/
function wordsOnce(meaning, english) {
	const once = /* @__PURE__ */ new Map();
	for (const word of tellingWords(meaning, english)) {
		const base = english ? englishBase(word) : word;
		const known = [...once.keys()].find((other) => sameBase(other, base)) ?? base;
		once.set(known, (once.get(known) ?? true) && isIngForm(word, english));
	}
	return once;
}
/** Whether an English word is an -ing form: "burning", not "thing". */
const isIngForm = (word, english) => english && word.endsWith("ing") && !sameBase(word, englishBase(word));
/** Whether a meaning is a verb's: "to burn". */
const isVerbMeaning = (meaning) => /^to\s/iu.test(meaning.replace(/^\([^)]*\)\s*/u, ""));
/** The share of a gloss's telling words that the translation must have for the gloss to be what it says. */
const ENOUGH = .5;
/**
* Whether the translation says one of the English meaning's glosses, between commas and semicolons, and not only a word
* that happens to stand in it: "his life was hard" does not say "to be ashamed", nor "she gave it to her" "additional
* money given to the employees" (Arabic starter book, 27 Dec 2026). Words that say nothing alone ("have", "he") count
* only in a gloss made of nothing else: "to be", "will".
*/
function saysEnoughOf(meaning, said) {
	if (beAlone(meaning) && said.some((one) => one.base === "be")) return true;
	return withoutBrackets(meaning).replace(ABOUT_THE_WORD, ",").split(/[,;/]/u).some((gloss) => shareSaid(gloss, said) >= ENOUGH || gloss.split(/\bor\b/u).some((wording) => shareSaid(wording, said) === 1));
}
/** The share of a gloss's telling words that the translation has. */
function shareSaid(gloss, said) {
	const all = tellingWords(gloss, true).filter((w) => /^[a-z']/u.test(w));
	const telling = all.filter((w) => !SAYS_NOTHING.has(englishBase(w)));
	const counted = telling.length > 0 ? telling : all;
	const matched = counted.filter((w) => said.some((one) => sameBase(one.base, englishBase(w))));
	return counted.length > 0 ? matched.length / counted.length : 0;
}
/** What a definition says about a word or name, not what the word means: only the name after it counts. */
const ABOUT_THE_WORD = /\b(?:a transliteration of(?: the English(?: (?:male|female|given|name|surname|and|or))*)?|equivalent to English|diminutive of|clipping of|short for)\b/giu;
/** A meaning without its notes in brackets, brackets within brackets too; the whole of one that is all notes. */
function withoutBrackets(meaning) {
	let outside = meaning;
	for (let before = ""; before !== outside;) {
		before = outside;
		outside = outside.replace(/\([^()]*\)/g, " ");
	}
	return outside.trim() === "" ? meaning : outside;
}
/**
* The index of the meaning the translation fits best: the one with most of its words in the translation; the
* dictionary's order breaks a tie. -1 when no meaning shares a word with it. `target`: the translation's language.
* `nounsForActs`: see SentenceTranslations.
*/
function senseFittingTranslation(meanings, translation, target, helperBe = .5, nounsForActs = false) {
	const english = target === "en";
	const said = words(translation).map((w) => ({
		base: english ? englishBase(w) : w,
		ing: isIngForm(w, english)
	}));
	let best = -1;
	let bestScore = 0;
	let bestIngOnly = false;
	meanings.forEach((meaning, i) => {
		if (english && !saysEnoughOf(meaning, said)) return;
		let score = 0;
		let ingOnly = false;
		const helper = english && !beAlone(meaning) ? helperBe : 1;
		for (const [w, onlyIng] of wordsOnce(meaning, english)) {
			const matching = said.filter((s) => sameBase(s.base, w));
			if (matching.length === 0) continue;
			score += w === "be" ? helper : 1;
			if (onlyIng && !matching.some((s) => s.ing)) ingOnly = true;
		}
		const verbForNoun = score === bestScore && bestIngOnly && !ingOnly && !nounsForActs && isVerbMeaning(meaning);
		if (score > bestScore || verbForNoun) {
			best = i;
			bestScore = score;
			bestIngOnly = ingOnly;
		}
	});
	return best;
}
/**
* Word classes whose words often turn into no word of their own in a translation: they mark how other words relate
* (的, の, 了, -님, a case ending), count (三頭: 頭) or point (the). As Wiktionary names its sections.
*/
const GRAMMAR_CLASSES = /* @__PURE__ */ new Set([
	"particle",
	"postposition",
	"article",
	"classifier",
	"counter",
	"suffix",
	"affix",
	"clitic",
	"auxiliary",
	"determiner",
	"conjunction",
	"preposition"
]);
/** The Wiktionary sections (lower case) each word class an analyser gives (Token.wordClass) is found under. */
const SECTIONS_OF_CLASS = {
	noun: ["noun", "proper noun"],
	"noun or number": [
		"noun",
		"proper noun",
		"numeral",
		"number"
	],
	"proper noun": ["proper noun", "noun"],
	pronoun: ["pronoun"],
	numeral: ["numeral", "number"],
	verb: ["verb"],
	adjective: ["adjective", "adjectival noun"],
	adverb: ["adverb"],
	"noun or adjective": [
		"noun",
		"proper noun",
		"adjective",
		"adjectival noun"
	],
	"noun, adjective or adverb": [
		"noun",
		"proper noun",
		"adjective",
		"adjectival noun",
		"adverb"
	],
	"adjective or adverb": [
		"adjective",
		"adverb",
		"adjectival noun"
	],
	determiner: [
		"determiner",
		"adnominal",
		"prenoun"
	],
	particle: ["particle", "postposition"],
	auxiliary: [
		"auxiliary",
		"suffix",
		"copula"
	],
	conjunction: ["conjunction", "adverb"],
	interjection: ["interjection"],
	preposition: ["preposition"],
	counter: ["counter", "classifier"],
	classifier: ["classifier", "counter"],
	prefix: ["prefix"],
	suffix: ["suffix"]
};
/** The classes that say an Arabic word is no verb by the way it is written. */
const WRITTEN_AS_NO_VERB = /* @__PURE__ */ new Set(["noun or adjective", "noun, adjective or adverb"]);
/**
* For an Arabic word written as no verb, the senses that are the word's own, where it has any: those of the word it is
* made from share its root, and the translation chose them by that word's other meanings. التعقيد "complexity" showed
* عقد "making of magic knots" for a sentence with "making", and شعورًا "feeling" شعر "to sense" (24 Dec 2026). None where the only senses left say "verbal noun of" its verb: the
* verb's meaning tells more (في جعل "in making", 25 Dec 2026).
*/
function ownPlaces(senses, places, wordClass) {
	if (!wordClass || !WRITTEN_AS_NO_VERB.has(wordClass)) return places;
	const own = places.filter((i) => !senses[i].ofItsRoot && !isMadeFrom(senses[i]));
	if (own.length > 0) return own;
	return places.every((i) => isMadeFrom(senses[i])) ? [] : places;
}
/** The places of the senses in the word's class; null when the class is unknown or no sense is in it, so all count. */
function placesInClass(senses, wordClass) {
	if (wordClass === "adjective, else number, else noun") return placesInClass(senses, "adjective") ?? placesInClass(senses, "numeral") ?? placesInClass(senses, "noun");
	if (wordClass === "adjective, else noun") return placesInClass(senses, "adjective") ?? placesInClass(senses, "noun or adjective");
	if (wordClass === "adjective before verb") return orNull([...placesInClass(senses, "adjective") ?? [], ...placesInClass(senses, "verb") ?? []]);
	if (wordClass === "any but verb") return orNull(senses.flatMap((sense, i) => VERB_SECTIONS.has(sense.partOfSpeech.toLowerCase()) ? [] : [i]));
	if (wordClass === "question word") return orNull(senses.flatMap((sense, i) => sense.ownSense && ASKS.test(sense.text) ? [i] : []));
	const sections = wordClass ? SECTIONS_OF_CLASS[wordClass.toLowerCase()] : void 0;
	if (!sections) return null;
	const own = ownPlaces(senses, senses.flatMap((sense, i) => sense.fromAnalyser || sections.includes(sense.partOfSpeech.toLowerCase()) ? [i] : []), wordClass);
	return orNull(own);
}
const VERB_SECTIONS = /* @__PURE__ */ new Set(["verb", "auxiliary"]);
/** HiLight's own "what", "how", "why", "(with) what", "which, what kind of" and "who (in a question)". */
const ASKS = /^(?:\(?with\)? )?(?:what|how|why|which, what kind|who \(in a question)\b/u;
const orNull = (places) => places.length > 0 ? places : null;
/**
* The sense that fits the word in its sentence; -1 when nothing tells.
* When the language's analyser gave the word's class in this sentence (`wordClass`, see Token.wordClass), only the
* senses of that class are weighed, and the first of them is taken when the translation tells no more: Korean 이
* before a noun is the determiner "this", not the noun "tooth". Then, read off the translation (when there is one):
* 1. The word's own words in the translation choose: húmedo is "damp", era is "was" (ser, "to be"). Its words in
*    the translation of its clause alone, when they say something, come before its words in the whole sentence's:
*    a small translation model reads a word in a long sentence wrongly more often than in its own clause ("Ni que iba
*    a pasar las próximas semanas…" came back "it was going to happen the next few weeks", its clause "he was going
*    to spend the next few weeks", check of 10 Dec 2026).
* 2. A word that turned into no word of its own (or only into "the", "of") does a grammar job: its first grammar
*    sense (的 in 美味的野草: the particle, not the adjective "bright; clear"). So does one whose empty mark was
*    checked against the translation without it, when the words it adds there fit no sense.
* 3. Only when the word's own words are not known: the whole translation, the sense sharing most words with it (F1).
*/
function fittingSense(senses, translations, wordClass) {
	const usable = senses.flatMap((sense, i) => isLetterName(sense.text) || sense.note ? [] : [i]);
	const particle = wordClass === "Particle" && usable.some((i) => senses[i].ownSense && senses[i].partOfSpeech === "Particle");
	const ownSenses = wordClass === "Counter" ? [] : usable.filter((i) => senses[i].ownSense && !(particle && senses[i].partOfSpeech === "Noun"));
	const own = wordClass === "no measure word" ? orAll(ownSenses, (i) => senses[i].partOfSpeech !== "Classifier") : ownSenses;
	const words = own.length > 0 ? own : usable;
	const named = translations ? ownSenseNamed(senses, words, translations) : -1;
	if (named >= 0) return named;
	const inClass = placesInClass(senses, wordClass)?.filter((i) => words.includes(i)) ?? null;
	const places = inClass && inClass.length > 0 ? inClass : words.length > 0 ? words : senses.map((_, i) => i);
	const fit = translations ? senseReadOffTranslation(places.map((i) => senses[i]), translations) : -1;
	if (fit >= 0) return places[fit];
	const likely = wordClass === "proper noun" ? inClass : [...inClass ?? [], ...words];
	if (inClass && inClass.length > 0) return likely?.find((i) => senses[i].simple) ?? inClass[0];
	return own.length > 0 ? own[0] : -1;
}
/** Those that pass the test, or all of them where none does. */
function orAll(places, passes) {
	const passing = places.filter(passes);
	return passing.length > 0 ? passing : [...places];
}
/**
* The first of the app's own grammar-word senses (grammar-senses.ts) that gives one of the word's own words in the
* translation, as it gives it: -1 when none does. The words that say nothing about a content word's sense ("by",
* "to", "of", "I") are exactly what a grammar word turns into, and its own senses are short lists of them, so Swedish
* av is "by" in a passive sentence and att "to (before a verb)" before an infinitive, where the dictionary order gave
* "of" and "that" (held-out check, 14 Dec 2026). Before the analyser's word class: Chinese 我 tagged as a noun was
* "a surname". Only a short reading counts, as in step 1.
*/
function ownSenseNamed(senses, places, translations) {
	const readings = [translations.clause, translations.own].filter((own) => !!own && own.length > 0 && own.length <= 4);
	for (const reading of readings) {
		const said = new Set(reading.map((word) => word.toLowerCase()));
		for (const i of places) {
			const sense = senses[i];
			if (!sense.ownSense) continue;
			if (senseWords(sense).some((word) => word && said.has(word))) return i;
		}
	}
	return -1;
}
/**
* The words one of the app's own senses gives for the word: without its notes, and without the "to" of a verb. That "to"
* is only how a verb is written: Chinese 上, "to" in the translation, was "to go up" and not "on" (25 Dec 2026).
*/
function senseWords(sense) {
	const plain = sense.text.replace(/\([^)]*\)/gu, " ").toLowerCase();
	return (sense.partOfSpeech === "Verb" ? plain.replace(/(^|[,;])\s*to\s+/gu, "$1") : plain).split(/[\s,;/]+/u);
}
/**
* Words that, alone, say nothing about a word's sense: a clause translated alone often gains a subject or a helping
* verb ("tocó" alone is "he touched", "passait sur la route" "was on the road"), and those must not choose.
*/
const SAYS_NOTHING = /* @__PURE__ */ new Set([...FILLER, ..."i you he she we they me him her us them my your his our their was were are been have has had do did will would can could shall should may might must".split(" ")]);
/** Whether the word turned into nothing but words that say nothing alone: "had to", "was", "you". */
const onlyHelpers = (own, to) => to === "en" && own.flatMap(words).every((word) => word.startsWith("'") || SAYS_NOTHING.has(word));
/**
* Whether each gloss of a verb's meaning is made of such words: "to be", "to have to". They fit such a translation; "to have,
* to eat" does not, which Korean 하다 "to do" was wherever the translation held "had to" (starter book, 27 Dec 2026).
*/
const isHelper = (meaning) => withoutBrackets(meaning).split(/[,;/]/u).every((gloss) => words(gloss).every((word) => SAYS_NOTHING.has(word) || word === "there"));
/** Of the senses, the one the translation fits (steps 1 to 3 of fittingSense); -1 when none does. */
function senseReadOffTranslation(senses, translations) {
	if (senses.length === 0) return -1;
	const { whole, own, to, clause, nounsForActs } = translations;
	const glossed = senses.some((sense) => !sense.describes);
	const meanings = senses.map((sense) => glossed && sense.describes ? "" : sense.text);
	const helperBe = senses.some((sense) => sense.fromAnalyser) ? 0 : void 0;
	if (clause && clause.length <= 4 && clause.some((w) => !SAYS_NOTHING.has(w.toLowerCase()))) {
		const fit = senseFittingTranslation(meanings, clause.join(" "), to, helperBe, nounsForActs);
		if (fit >= 0) return fit;
	}
	const telling = own?.filter((w) => to !== "en" || !FILLER.has(w.toLowerCase())) ?? null;
	if (own && telling && telling.length > 0 && own.length <= 4) {
		const fit = senseFittingTranslation(onlyHelpers(own, to) ? meanings.map((meaning) => isVerbMeaning(meaning) && !isHelper(meaning) ? "" : meaning) : meanings, own.join(" "), to, helperBe, nounsForActs);
		if (fit >= 0) return fit;
	}
	if (telling && telling.length === 0 || translations.emptyMark) return senses.findIndex((sense) => sense.fromAnalyser || grammarSense(sense));
	return own === null ? senseFittingTranslation(meanings, whole, to, 0, nounsForActs) : -1;
}
/**
* A sense that says what a word does rather than what it means: one in a grammar word class, one that gives no
* English word, only a description in brackets (CC-CEDICT's "(used before a verb to indicate an action in progress)"),
* or Wiktionary's description in place of a gloss (地: "Particle indicating the preceding word is used as an adverb").
*/
function grammarSense(sense) {
	return GRAMMAR_CLASSES.has(sense.partOfSpeech.toLowerCase()) || /^\([^()]*\)$/.test(sense.text.trim()) || sense.describes === true;
}
// tools/compare-shown/shown.ts
/** replay <langs>: which sense the chooser takes now, for the recorded words. */
const out = {};
for (const l of process.argv[2].split(" ")) out[l] = JSON.parse(readFileSync(`/tmp/lang/star/tr-${l}.json`, "utf8")).map((r) => r.panel && r.full.length > 1 ? fittingSense(r.full, r.tr ?? null, r.cl) : -2);
writeFileSync(process.argv[3], JSON.stringify(out));
process.exit(0);
export {};
