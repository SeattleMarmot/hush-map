import campus from "../data/campus.demo.json";
import { samplePack } from "./sample";
window.hushOffline ??= { campus, images: {}, localMap: samplePack() };
window.hushDashboard = true;
