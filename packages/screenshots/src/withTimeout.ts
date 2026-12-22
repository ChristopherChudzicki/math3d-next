/** Rejects if `fn` outlives the deadline. It does not stop `fn`. */
const withTimeout = async <T>(
  deadlineMs: number,
  fn: () => Promise<T>,
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`deadline of ${deadlineMs}ms passed`)),
      deadlineMs,
    );
  });
  try {
    return await Promise.race([fn(), deadline]);
  } finally {
    clearTimeout(timer!);
  }
};

export { withTimeout };
