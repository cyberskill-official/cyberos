// Hole (b): a barrel. The route reads the whole namespace, so the tracer follows each re-export.
export * from "./inner";
export { named as renamed } from "./named";
