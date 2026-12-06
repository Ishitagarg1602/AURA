/**
 * C++ LeetCode-Style Solution Harness Wrapper
 * Wraps user's `Solution` class code with an automated C++ main driver.
 */

function wrapCppHarness(userCode) {
  // If user code already includes a custom main function, execute as-is
  if (userCode.includes('int main(') || userCode.includes('int main ()')) {
    return userCode;
  }

  return `
#include <iostream>
#include <vector>
#include <string>
#include <sstream>
#include <algorithm>
#include <cctype>
#include <unordered_map>
#include <unordered_set>
#include <map>
#include <set>
#include <queue>
#include <stack>
#include <deque>
#include <numeric>
#include <climits>
#include <cmath>
using namespace std;

${userCode}

static string cleanToken(const string& s) {
    string res = "";
    for (char c : s) {
        if (c != '[' && c != ']' && c != ',' && c != '"') {
            res += c;
        }
    }
    return res;
}

static vector<int> parseIntsFromLine(const string& line) {
    string clean = "";
    for (char c : line) {
        if (c == '[' || c == ']' || c == ',') clean += ' ';
        else clean += c;
    }
    stringstream ss(clean);
    vector<int> res;
    int val;
    while (ss >> val) res.push_back(val);
    return res;
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    vector<string> lines;
    string line;
    while (getline(cin, line)) {
        bool hasNonSpace = false;
        for (char c : line) { if (!isspace((unsigned char)c)) { hasNonSpace = true; break; } }
        if (hasNonSpace) lines.push_back(line);
    }

    vector<int> nums;
    int target = 0;

    if (!lines.empty() && lines[0].find('[') != string::npos) {
        nums = parseIntsFromLine(lines[0]);
        if (lines.size() >= 2) {
            vector<int> t = parseIntsFromLine(lines[1]);
            if (!t.empty()) target = t[0];
        }
    } else if (lines.size() >= 3 && parseIntsFromLine(lines[0]).size() == 1) {
        nums = parseIntsFromLine(lines[1]);
        vector<int> t = parseIntsFromLine(lines[2]);
        if (!t.empty()) target = t[0];
    } else if (lines.size() >= 2) {
        nums = parseIntsFromLine(lines[0]);
        vector<int> t = parseIntsFromLine(lines[1]);
        if (!t.empty()) target = t[0];
    } else if (lines.size() == 1) {
        vector<int> all = parseIntsFromLine(lines[0]);
        if (all.size() >= 2) {
            target = all.back();
            all.pop_back();
            nums = all;
        }
    }

    Solution sol;
    vector<int> ans = sol.twoSum(nums, target);

    for (size_t i = 0; i < ans.size(); i++) {
        if (i > 0) cout << " ";
        cout << ans[i];
    }
    cout << "\\n";

    return 0;
}
`;
}

module.exports = {
  wrapCppHarness
};
