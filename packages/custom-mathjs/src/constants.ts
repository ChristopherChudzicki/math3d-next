import { factory } from "mathjs";

declare module "mathjs" {
  export interface MathJsInstance {
    // @ts-expect-error can't change the type of mathjs I
    i: [number, number, number];
    j: [number, number, number];
    k: [number, number, number];
    i$hat: [number, number, number];
    j$hat: [number, number, number];
    k$hat: [number, number, number];
    x$hat: [number, number, number];
    y$hat: [number, number, number];
    z$hat: [number, number, number];
    I: Complex;
  }
}

type Vector3 = [number, number, number];

const vector = (name: string, value: Vector3) => factory(name, [], () => value);

const constants = {
  i: vector("i", [1, 0, 0]),
  j: vector("j", [0, 1, 0]),
  k: vector("k", [0, 0, 1]),
  // `\hat{i}` … `\hat{z}`: the plain-hat names of the unit vectors.
  i$hat: vector("i$hat", [1, 0, 0]),
  j$hat: vector("j$hat", [0, 1, 0]),
  k$hat: vector("k$hat", [0, 0, 1]),
  x$hat: vector("x$hat", [1, 0, 0]),
  y$hat: vector("y$hat", [0, 1, 0]),
  z$hat: vector("z$hat", [0, 0, 1]),
  I: factory("I", ["complex"], ({ complex }) => {
    return complex(0, 1);
  }),
  imaginaryI: factory("imaginaryI", ["complex"], ({ complex }) => {
    return complex(0, 1);
  }),
};

export default constants;
