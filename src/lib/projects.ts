import albums from "../data/work-albums.json";
export const services = [
  { id: "micro", icon: "layers" },
  { id: "marmorino", icon: "lines" },
  { id: "render", icon: "trowel" },
  { id: "mass", icon: "waves" },
  { id: "finish", icon: "grid" },
] as const;
export type Service = (typeof services)[number]["id"];
export type Project = {
  id: string;
  title: string;
  city: string;
  category: "hotel" | "home" | "retail" | "corporate";
  service: Service;
  image: string;
  photos: string[];
  material: string;
  descriptionKey: string;
};
// Real work albums supplied by the team. City associations await confirmation.
export const projects = albums as Project[];
