/**
 * Java LeetCode-Style Solution Harness Wrapper
 * Universal Driver Generator with support for Primitives, Arrays, 2D Matrices,
 * ListNodes, TreeNodes (depth-aware recursive tree parser), JSON Parameter Objects, and Reflection Invocation.
 */

function wrapJavaHarness(userCode) {
  // If user code already includes a custom main method, execute as-is
  if (userCode.includes('public static void main') || userCode.includes('static void main')) {
    return userCode;
  }

  // Separate import statements from class body so imports are placed at top of file
  const importLines = [];
  const codeLines = [];
  userCode.split('\n').forEach(line => {
    if (line.trim().startsWith('import ')) {
      importLines.push(line);
    } else {
      codeLines.push(line);
    }
  });

  const userImports = importLines.join('\n');
  const cleanUserCode = codeLines.join('\n');

  return `import java.util.*;
import java.io.*;
import java.lang.reflect.*;
${userImports}

// Standard Data Structures for Competitive Coding
class ListNode {
    public int val;
    public ListNode next;
    public ListNode() {}
    public ListNode(int val) { this.val = val; }
    public ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}

class TreeNode {
    public int val;
    public TreeNode left;
    public TreeNode right;
    public TreeNode() {}
    public TreeNode(int val) { this.val = val; }
    public TreeNode(int val, TreeNode left, TreeNode right) {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}

${cleanUserCode}

public class Main {
    public static void main(String[] args) {
        try {
            BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line).append("\\n");
            }
            String inputStr = sb.toString().trim();
            if (inputStr.isEmpty()) return;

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

            // Parse inputs (Supports JSON object or positional tokens)
            Map<String, String> jsonMap = parseJsonObject(inputStr);

            for (int i = 0; i < paramTypes.length; i++) {
                Class<?> type = paramTypes[i];
                String paramName = targetMethod.getParameters()[i].getName();
                String rawVal = getParamValueForIndex(i, paramName, type, jsonMap, inputStr);
                params[i] = parseType(rawVal, type);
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

    private static Map<String, String> parseJsonObject(String str) {
        Map<String, String> map = new LinkedHashMap<>();
        if (!str.startsWith("{") || !str.endsWith("}")) return map;

        String inner = str.substring(1, str.length() - 1);
        int depth = 0;
        boolean inQuotes = false;
        StringBuilder keySb = new StringBuilder();
        StringBuilder valSb = new StringBuilder();
        boolean readingKey = true;

        for (int i = 0; i < inner.length(); i++) {
            char c = inner.charAt(i);
            if (c == '"' && (i == 0 || inner.charAt(i - 1) != '\\\\')) {
                inQuotes = !inQuotes;
            }

            if (!inQuotes) {
                if (c == '{' || c == '[') depth++;
                else if (c == '}' || c == ']') depth--;
            }

            if (c == ':' && depth == 0 && !inQuotes && readingKey) {
                readingKey = false;
                continue;
            }

            if (c == ',' && depth == 0 && !inQuotes) {
                String k = keySb.toString().replace("\\"", "").trim();
                String v = valSb.toString().trim();
                if (!k.isEmpty()) map.put(k, v);
                keySb.setLength(0);
                valSb.setLength(0);
                readingKey = true;
                continue;
            }

            if (readingKey) keySb.append(c);
            else valSb.append(c);
        }

        String k = keySb.toString().replace("\\"", "").trim();
        String v = valSb.toString().trim();
        if (!k.isEmpty()) map.put(k, v);

        return map;
    }

    private static String getParamValueForIndex(int idx, String name, Class<?> type, Map<String, String> map, String rawInput) {
        if (!map.isEmpty()) {
            if (map.containsKey(name)) return map.get(name);
            for (String key : map.keySet()) {
                if (key.equalsIgnoreCase(name)) return map.get(key);
            }

            if (type == TreeNode.class) {
                if (map.containsKey("tree")) return map.get("tree");
                if (map.containsKey("root")) return map.get("root");
                for (String v : map.values()) {
                    if (v.startsWith("{") && v.contains("val")) return v;
                }
            }

            if (type == ListNode.class) {
                if (map.containsKey("head")) return map.get("head");
                if (map.containsKey("list")) return map.get("list");
            }

            if (type == int.class || type == Integer.class) {
                String lowerName = name.toLowerCase();
                if (lowerName.equals("k") || lowerName.equals("arg1") || idx == 1) {
                    if (map.containsKey("k")) return map.get("k");
                }
                if (lowerName.contains("target") || lowerName.contains("sum") || idx == 2) {
                    if (map.containsKey("target_sum")) return map.get("target_sum");
                    if (map.containsKey("target")) return map.get("target");
                }
                if (lowerName.equals("n")) {
                    if (map.containsKey("n")) return map.get("n");
                }
            }

            List<String> values = new ArrayList<>(map.values());
            if (idx < values.size()) return values.get(idx);
        }

        String[] lines = rawInput.split("\\r?\\n");
        List<String> cleanLines = new ArrayList<>();
        for (String l : lines) {
            if (!l.trim().isEmpty()) cleanLines.add(l.trim());
        }

        if (!cleanLines.isEmpty()) {
            boolean hasLengthHeader = false;
            if (cleanLines.size() >= 2 && cleanLines.get(0).matches("^-?\\\\d+$")) {
                try {
                    int nHeader = Integer.parseInt(cleanLines.get(0));
                    String[] secondLineTokens = cleanLines.get(1).split("[,\\s]+");
                    if (secondLineTokens.length == nHeader || (secondLineTokens.length > 1 && nHeader > 0)) {
                        hasLengthHeader = true;
                    }
                } catch (Exception ignored) {}
            }

            int lineOffset = hasLengthHeader ? 1 : 0;
            int effectiveIdx = idx + lineOffset;
            if (effectiveIdx < cleanLines.size()) {
                return cleanLines.get(effectiveIdx);
            }
        }

        return rawInput;
    }

    private static Object parseType(String str, Class<?> type) {
        if (str == null || str.isEmpty()) {
            if (type == int.class || type == Integer.class) return 0;
            if (type == boolean.class || type == Boolean.class) return false;
            return null;
        }

        String cleaned = str.replace("\\"", "").trim();

        if (type == int.class || type == Integer.class) {
            return Integer.parseInt(cleaned.replaceAll("[^0-9-]", ""));
        } else if (type == long.class || type == Long.class) {
            return Long.parseLong(cleaned.replaceAll("[^0-9-]", ""));
        } else if (type == double.class || type == Double.class) {
            return Double.parseDouble(cleaned.replaceAll("[^0-9.-]", ""));
        } else if (type == boolean.class || type == Boolean.class) {
            return Boolean.parseBoolean(cleaned.toLowerCase());
        } else if (type == String.class) {
            return cleaned;
        } else if (type == int[].class) {
            return parseIntegerArray(str);
        } else if (type == int[][].class) {
            return parseInteger2DArray(str);
        } else if (type == String[].class) {
            return parseStringArray(str);
        } else if (List.class.isAssignableFrom(type)) {
            int[] arr = parseIntegerArray(str);
            List<Integer> list = new ArrayList<>();
            for (int a : arr) list.add(a);
            return list;
        } else if (type == ListNode.class) {
            if (str.trim().startsWith("{")) {
                return parseLinkedListFromJson(str);
            }
            int[] arr = parseIntegerArray(str);
            return createLinkedList(arr);
        } else if (type == TreeNode.class) {
            return parseTreeFromJson(str);
        }

        return cleaned;
    }

    private static int[] parseIntegerArray(String str) {
        List<Integer> list = new ArrayList<>();
        String raw = str.replace("[", "").replace("]", "").trim();
        if (raw.isEmpty()) return new int[0];

        String[] parts = raw.split("[,\\s]+");
        for (String p : parts) {
            String c = p.trim();
            if (!c.isEmpty() && !c.equals("null")) {
                try {
                    list.add(Integer.parseInt(c));
                } catch (Exception ignored) {}
            }
        }
        int[] res = new int[list.size()];
        for (int i = 0; i < list.size(); i++) res[i] = list.get(i);
        return res;
    }

    private static int[][] parseInteger2DArray(String str) {
        List<int[]> list = new ArrayList<>();
        if (!str.contains("[")) return new int[0][0];

        int depth = 0;
        StringBuilder sb = new StringBuilder();
        for (char c : str.toCharArray()) {
            if (c == '[') {
                depth++;
                if (depth == 2) sb.setLength(0);
            } else if (c == ']') {
                if (depth == 2) {
                    list.add(parseIntegerArray(sb.toString()));
                    sb.setLength(0);
                }
                depth--;
            } else if (depth == 2) {
                sb.append(c);
            }
        }
        return list.toArray(new int[0][]);
    }

    private static String[] parseStringArray(String str) {
        List<String> list = new ArrayList<>();
        String raw = str.replace("[", "").replace("]", "").replace("\\"", "").trim();
        if (raw.isEmpty()) return new String[0];

        String[] parts = raw.split("[,\\s]+");
        for (String p : parts) {
            if (!p.trim().isEmpty()) list.add(p.trim());
        }
        return list.toArray(new String[0]);
    }

    private static ListNode createLinkedList(int[] arr) {
        if (arr == null || arr.length == 0) return null;
        ListNode dummy = new ListNode(0);
        ListNode curr = dummy;
        for (int val : arr) {
            curr.next = new ListNode(val);
            curr = curr.next;
        }
        return dummy.next;
    }

    private static ListNode parseLinkedListFromJson(String str) {
        if (str == null || str.trim().isEmpty() || str.trim().equals("null") || str.trim().equals("{}")) {
            return null;
        }
        String s = str.trim();
        if (s.startsWith("[")) {
            int[] arr = parseIntegerArray(s);
            return createLinkedList(arr);
        }
        if (!s.startsWith("{") || !s.endsWith("}")) return null;

        try {
            String valStr = extractTopLevelField(s, "val");
            if (valStr == null || valStr.equals("null")) return null;

            int val = Integer.parseInt(valStr.replaceAll("[^0-9-]", ""));
            ListNode node = new ListNode(val);

            String nextStr = extractTopLevelField(s, "next");
            node.next = parseLinkedListFromJson(nextStr);

            return node;
        } catch (Exception e) {
            return null;
        }
    }

    private static TreeNode parseTreeFromJson(String str) {
        if (str == null || str.trim().isEmpty() || str.trim().equals("null") || str.trim().equals("{}")) {
            return null;
        }

        String s = str.trim();
        if (!s.startsWith("{") || !s.endsWith("}")) return null;

        try {
            String valStr = extractTopLevelField(s, "val");
            if (valStr == null || valStr.equals("null")) return null;

            int val = Integer.parseInt(valStr.replaceAll("[^0-9-]", ""));
            TreeNode node = new TreeNode(val);

            String leftStr = extractTopLevelField(s, "left");
            String rightStr = extractTopLevelField(s, "right");

            node.left = parseTreeFromJson(leftStr);
            node.right = parseTreeFromJson(rightStr);

            return node;
        } catch (Exception e) {
            return null;
        }
    }

    private static String extractTopLevelField(String json, String keyName) {
        if (json == null || !json.startsWith("{")) return null;
        String searchKey = "\\"" + keyName + "\\"";

        int depth = 0;
        boolean inQuotes = false;

        for (int i = 1; i < json.length() - 1; i++) {
            char c = json.charAt(i);

            if (!inQuotes && depth == 0 && json.startsWith(searchKey, i)) {
                int colon = json.indexOf(":", i + searchKey.length());
                if (colon != -1) {
                    int start = colon + 1;
                    while (start < json.length() && Character.isWhitespace(json.charAt(start))) start++;
                    if (start < json.length()) {
                        if (json.startsWith("null", start)) return "null";
                        if (json.charAt(start) == '{' || json.charAt(start) == '[') {
                            char openChar = json.charAt(start);
                            char closeChar = openChar == '{' ? '}' : ']';
                            int subDepth = 0;
                            boolean subInQuotes = false;
                            for (int j = start; j < json.length(); j++) {
                                char sc = json.charAt(j);
                                if (sc == '"' && (j == 0 || json.charAt(j - 1) != '\\\\')) {
                                    subInQuotes = !subInQuotes;
                                }
                                if (!subInQuotes) {
                                    if (sc == openChar) subDepth++;
                                    else if (sc == closeChar) {
                                        subDepth--;
                                        if (subDepth == 0) return json.substring(start, j + 1);
                                    }
                                }
                            }
                        } else {
                            int end = start;
                            boolean valInQuotes = false;
                            while (end < json.length()) {
                                char ec = json.charAt(end);
                                if (ec == '"' && (end == 0 || json.charAt(end - 1) != '\\\\')) {
                                    valInQuotes = !valInQuotes;
                                }
                                if (!valInQuotes && (ec == ',' || ec == '}')) break;
                                end++;
                            }
                            return json.substring(start, end).trim();
                        }
                    }
                }
            }

            if (c == '"' && (i == 0 || json.charAt(i - 1) != '\\\\')) {
                inQuotes = !inQuotes;
            }
            if (!inQuotes) {
                if (c == '{' || c == '[') depth++;
                else if (c == '}' || c == ']') depth--;
            }
        }
        return null;
    }

    private static void printFormattedResult(Object result) {
        if (result == null) {
            System.out.println("null");
            return;
        }
        if (result instanceof int[]) {
            int[] arr = (int[]) result;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < arr.length; i++) {
                if (i > 0) sb.append(" ");
                sb.append(arr[i]);
            }
            System.out.println(sb.toString());
        } else if (result instanceof int[][]) {
            int[][] mat = (int[][]) result;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < mat.length; i++) {
                if (i > 0) sb.append(" ");
                for (int j = 0; j < mat[i].length; j++) {
                    if (j > 0) sb.append(",");
                    sb.append(mat[i][j]);
                }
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
        } else if (result instanceof ListNode) {
            ListNode curr = (ListNode) result;
            StringBuilder sb = new StringBuilder();
            while (curr != null) {
                if (sb.length() > 0) sb.append(" ");
                sb.append(curr.val);
                curr = curr.next;
            }
            System.out.println(sb.toString());
        } else if (result instanceof List) {
            List<?> list = (List<?>) result;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < list.size(); i++) {
                if (i > 0) sb.append(" ");
                sb.append(list.get(i));
            }
            System.out.println(sb.toString());
        } else if (result instanceof Boolean) {
            System.out.println((Boolean) result ? "1" : "0");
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
