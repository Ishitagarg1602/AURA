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

static vector<int> parseVectorInt(istream& is) {
    vector<int> res;
    string token;
    if (!(is >> token)) return res;
    
    string combined = token;
    while (combined.find(']') == string::npos && is >> token) {
        combined += " " + token;
    }
    
    string clean = "";
    for (char c : combined) {
        if (c == '[' || c == ']') continue;
        if (c == ',') clean += ' ';
        else clean += c;
    }
    
    stringstream ss(clean);
    int val;
    while (ss >> val) {
        res.push_back(val);
    }
    return res;
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    Solution sol;

    // Check input format
    // 1. Try reading input array/params from cin
    vector<int> nums = parseVectorInt(cin);
    
    int target = 0;
    cin >> target;

    // Call twoSum or solution method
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
