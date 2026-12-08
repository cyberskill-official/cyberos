// The entry of the canaries. Each import plants one hole that the tracer must not miss (review M1 of 23ef95cef).
import { nested, firstArg } from "./nested";
import * as barrel from "./barrel";
import { destructured, second } from "./top";
import { inString } from "./comments";
import "./seen";
import { byConst } from "./consts";

export const GET = () => [nested, firstArg, Object.values(barrel), destructured, second, inString, byConst];
