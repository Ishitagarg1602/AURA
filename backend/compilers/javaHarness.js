/**
 * Java LeetCode-Style Solution Harness Wrapper
 * Wraps user's `Solution` class code with an automated Java driver Main class.
 */

function wrapJavaHarness(userCode) {
  // If user code already includes a custom main method, execute as-is
  if (userCode.includes('public static void main') || userCode.includes('static void main')) {
    return userCode;
  }

  return `import java.util.*;
import java.io.*;
import java.lang.reflect.*;

${userCode}

public class Main {
    public static void main(String[] args) {
        try {
            Scanner sc = new Scanner(System.in);
            if (!sc.hasNext()) return;

            Solution sol = new Solution();
            Method targetMethod = null;

            for (Method m : Solution.class.getDeclaredMethods()) {
                if (Modifier.isPublic(m.getModifiers()) && !Modifier.isStatic(m.getModifiers())) {
                    targetMethod = m;
                    break;
                }
            }

            if (targetMethod == null) {
                Method[] methods = Solution.class.getDeclaredMethods();
                if (methods.length > 0) {
                    targetMethod = methods[0];
                }
            }

            if (targetMethod == null) {
                System.err.println("No public method found in Solution class.");
                System.exit(1);
            }

            Class<?>[] paramTypes = targetMethod.getParameterTypes();
            Object[] params = new Object[paramTypes.length];

            for (int i = 0; i < paramTypes.length; i++) {
                params[i] = parseInputToken(sc, paramTypes[i]);
            }

            Object result = targetMethod.invoke(sol, params);
            printFormattedResult(result);

        } catch (InvocationTargetException e) {
            Throwable cause = e.getCause() != null ? e.getCause() : e;
            cause.printStackTrace(System.err);
            System.exit(1);
        } catch (Exception e) {
            e.printStackTrace(System.err);
            System.exit(1);
        }
    }

    private static Object parseInputToken(Scanner sc, Class<?> type) {
        if (!sc.hasNext()) return null;

        if (type == int[].class) {
            return parseIntegerArray(sc);
        } else if (type == String[].class) {
            return parseStringArray(sc);
        } else if (type == int.class || type == Integer.class) {
            String token = sc.next();
            return Integer.parseInt(cleanToken(token));
        } else if (type == long.class || type == Long.class) {
            String token = sc.next();
            return Long.parseLong(cleanToken(token));
        } else if (type == double.class || type == Double.class) {
            String token = sc.next();
            return Double.parseDouble(cleanToken(token));
        } else if (type == boolean.class || type == Boolean.class) {
            String token = sc.next();
            return Boolean.parseBoolean(token.toLowerCase());
        } else if (type == String.class) {
            String token = sc.next();
            return token.replace("\\"", "");
        }
        
        return sc.next();
    }

    private static String cleanToken(String s) {
        return s.replace("[", "").replace("]", "").replace(",", "").replace("\\"", "").trim();
    }

    private static int[] parseIntegerArray(Scanner sc) {
        if (!sc.hasNext()) return new int[0];
        String first = sc.next();

        List<Integer> list = new ArrayList<>();

        // Format 1: Bracketed [2,7,11,15]
        if (first.contains("[")) {
            StringBuilder sb = new StringBuilder(first);
            while (!sb.toString().contains("]") && sc.hasNext()) {
                sb.append(" ").append(sc.next());
            }
            String raw = sb.toString().replace("[", "").replace("]", "").trim();
            if (!raw.isEmpty()) {
                String[] parts = raw.split("[,\\s]+");
                for (String p : parts) {
                    if (!p.trim().isEmpty()) {
                        try {
                            list.add(Integer.parseInt(p.trim()));
                        } catch (Exception ignored) {}
                    }
                }
            }
        } else {
            // Format 2: First token is array size N, followed by N integers
            try {
                int n = Integer.parseInt(cleanToken(first));
                for (int i = 0; i < n && sc.hasNext(); i++) {
                    String token = sc.next();
                    list.add(Integer.parseInt(cleanToken(token)));
                }
            } catch (Exception e) {
                // If not integer N, treat first token as element
                try {
                    list.add(Integer.parseInt(cleanToken(first)));
                } catch (Exception ignored) {}
            }
        }

        int[] res = new int[list.size()];
        for (int i = 0; i < list.size(); i++) {
            res[i] = list.get(i);
        }
        return res;
    }

    private static String[] parseStringArray(Scanner sc) {
        if (!sc.hasNext()) return new String[0];
        String first = sc.next();
        List<String> list = new ArrayList<>();

        if (first.contains("[")) {
            StringBuilder sb = new StringBuilder(first);
            while (!sb.toString().contains("]") && sc.hasNext()) {
                sb.append(" ").append(sc.next());
            }
            String raw = sb.toString().replace("[", "").replace("]", "").replace("\\"", "").trim();
            if (!raw.isEmpty()) {
                String[] parts = raw.split("[,\\s]+");
                for (String p : parts) {
                    if (!p.trim().isEmpty()) {
                        list.add(p.trim());
                    }
                }
            }
        } else {
            try {
                int n = Integer.parseInt(cleanToken(first));
                for (int i = 0; i < n && sc.hasNext(); i++) {
                    list.add(sc.next().replace("\\"", ""));
                }
            } catch (Exception e) {
                list.add(first.replace("\\"", ""));
            }
        }

        return list.toArray(new String[0]);
    }

    private static void printFormattedResult(Object result) {
        if (result == null) return;
        if (result instanceof int[]) {
            int[] arr = (int[]) result;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < arr.length; i++) {
                if (i > 0) sb.append(" ");
                sb.append(arr[i]);
            }
            System.out.println(sb.toString());
        } else if (result instanceof Object[]) {
            Object[] arr = (Object[]) result;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < arr.length; i++) {
                if (i > 0) sb.append(" ");
                sb.append(arr[i]);
            }
            System.out.println(sb.toString());
        } else if (result instanceof Boolean) {
            System.out.println((Boolean) result ? "true" : "false");
        } else {
            System.out.println(result.toString());
        }
    }
}
`;
}

module.exports = {
  wrapJavaHarness
};
